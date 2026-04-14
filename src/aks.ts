import * as pulumi from "@pulumi/pulumi";
import * as containerservice from "@pulumi/azure-native/containerservice";
import type { NetworkingResources } from "./networking";
import { location, tags } from "./config";

export interface AksResources {
    cluster: containerservice.ManagedCluster;
    kubeconfig: pulumi.Output<string>;
    oidcIssuerUrl: pulumi.Output<string>;
}

export function createAks(args: {
    networking: NetworkingResources;
    logAnalyticsWorkspaceId: pulumi.Input<string>;
}): AksResources {
    const cluster = new containerservice.ManagedCluster("aks-acme-fsi-prod", {
        resourceGroupName: args.networking.resourceGroup.name,
        resourceName: "aks-acme-fsi-prod",
        location,
        dnsPrefix: "aks-acme-fsi-prod",
        kubernetesVersion: "1.30",
        sku: { name: "Base", tier: "Standard" },
        identity: { type: "SystemAssigned" },
        oidcIssuerProfile: { enabled: true },
        securityProfile: {
            workloadIdentity: { enabled: true },
        },
        networkProfile: {
            networkPlugin: "azure",
            networkPluginMode: "overlay",
            networkPolicy: "azure",
            outboundType: "loadBalancer",
            podCidr: "10.240.0.0/16",
            serviceCidr: "10.2.0.0/16",
            dnsServiceIP: "10.2.0.10",
        },
        agentPoolProfiles: [
            {
                name: "system",
                mode: "System",
                vmSize: "Standard_D4s_v5",
                osType: "Linux",
                osSKU: "AzureLinux",
                type: "VirtualMachineScaleSets",
                count: 2,
                minCount: 2,
                maxCount: 5,
                enableAutoScaling: true,
                vnetSubnetID: args.networking.subnets.aksSystem.id,
                nodeTaints: ["CriticalAddonsOnly=true:NoSchedule"],
            },
        ],
        addonProfiles: {
            azureKeyvaultSecretsProvider: { enabled: true },
            omsagent: {
                enabled: true,
                config: {
                    logAnalyticsWorkspaceResourceID: args.logAnalyticsWorkspaceId,
                },
            },
        },
        tags,
    });

    new containerservice.AgentPool("aks-acme-fsi-prod-workload", {
        agentPoolName: "workload",
        resourceGroupName: args.networking.resourceGroup.name,
        resourceName: cluster.name,
        vmSize: "Standard_D8s_v5",
        mode: "User",
        osType: "Linux",
        osSKU: "AzureLinux",
        type: "VirtualMachineScaleSets",
        count: 3,
        minCount: 3,
        maxCount: 10,
        enableAutoScaling: true,
        vnetSubnetID: args.networking.subnets.aksWorkload.id,
        orchestratorVersion: "1.30",
        tags,
    });

    new containerservice.AgentPool("aks-acme-fsi-prod-gpu", {
        agentPoolName: "gpu",
        resourceGroupName: args.networking.resourceGroup.name,
        resourceName: cluster.name,
        vmSize: "Standard_NC6s_v3",
        mode: "User",
        osType: "Linux",
        osSKU: "AzureLinux",
        type: "VirtualMachineScaleSets",
        count: 1,
        minCount: 1,
        maxCount: 3,
        enableAutoScaling: true,
        vnetSubnetID: args.networking.subnets.aksGpu.id,
        orchestratorVersion: "1.30",
        nodeTaints: ["sku=gpu:NoSchedule"],
        tags,
    });

    new containerservice.AgentPool("aks-acme-fsi-prod-pci", {
        agentPoolName: "pci",
        resourceGroupName: args.networking.resourceGroup.name,
        resourceName: cluster.name,
        vmSize: "Standard_D4s_v5",
        mode: "User",
        osType: "Linux",
        osSKU: "AzureLinux",
        type: "VirtualMachineScaleSets",
        count: 2,
        minCount: 2,
        maxCount: 4,
        enableAutoScaling: true,
        vnetSubnetID: args.networking.subnets.aksWorkload.id,
        orchestratorVersion: "1.30",
        nodeTaints: ["pci-dss=true:NoSchedule"],
        tags,
    });

    const kubeconfig = pulumi
        .all([args.networking.resourceGroup.name, cluster.name])
        .apply(([resourceGroupName, resourceName]) =>
            containerservice.listManagedClusterUserCredentials({ resourceGroupName, resourceName }),
        )
        .apply((result) => Buffer.from(result.kubeconfigs[0].value, "base64").toString());

    const oidcIssuerUrl = cluster.oidcIssuerProfile.apply((profile) => profile?.issuerURL ?? "");

    return {
        cluster,
        kubeconfig,
        oidcIssuerUrl,
    };
}

