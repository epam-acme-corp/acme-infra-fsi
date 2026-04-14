import * as pulumi from "@pulumi/pulumi";
import * as k8s from "@pulumi/kubernetes";
import { createAks } from "./aks";
import { createDatabases } from "./databases";
import {
    approvedPciIngressNamespaces,
    databaseEgressPorts,
    databasePrivateEndpointCidrs,
    environment,
    hubAcrResourceId,
    hubFirewallPrivateIp,
    hubStackRef,
    namespaceUserGroupObjectIds,
    namespaces as namespaceSpecs,
    opcoPlatformGroupObjectId,
    opcoReadOnlyGroupObjectId,
} from "./config";
import { createManagedIdentities } from "./identity";
import { deployIngress } from "./ingress";
import { configureMonitoring } from "./monitoring";
import { configureNetworkPolicies } from "./networkPolicies";
import { createNamespaces } from "./namespaces";
import { createNetworking } from "./networking";
import { buildOutputs } from "./outputs";
import { configureRbac } from "./rbac";
import { configureSecurity } from "./security";

const hub = new pulumi.StackReference(hubStackRef);

const networking = createNetworking({
    hubVnetId: hub.requireOutput("hubVnetId"),
    hubResourceGroupName: hub.requireOutput("hubResourceGroupName"),
});

const aks = createAks({
    networking,
    logAnalyticsWorkspaceId: hub.requireOutput("logAnalyticsWorkspaceId"),
});

const databases = createDatabases({
    networking,
    privateDnsZoneIds: hub.requireOutput("privateDnsZoneIds"),
});

const identities = createManagedIdentities({
    networking,
    aksCluster: aks.cluster,
    aksOidcIssuerUrl: aks.oidcIssuerUrl,
    hubResourceGroupName: hub.requireOutput("hubResourceGroupName"),
    keyVaultUri: hub.requireOutput("keyVaultUri"),
    acrLoginServer: hub.requireOutput("acrLoginServer"),
});

const k8sProvider = new k8s.Provider("aks-k8s-provider", {
    kubeconfig: aks.kubeconfig,
});

createNamespaces({
    provider: k8sProvider,
    namespaces: namespaceSpecs,
});

configureNetworkPolicies({
    provider: k8sProvider,
    namespaces: namespaceSpecs,
    databasePrivateEndpointCidrs,
    databaseEgressPorts,
    hubFirewallPrivateIp,
    approvedPciIngressNamespaces,
});

pulumi
    .output(hub.requireOutput("keyVaultUri"))
    .apply((keyVaultUri) => {
        configureSecurity({
            provider: k8sProvider,
            keyVaultUri,
            identities: identities.identities,
        });

        deployIngress({
            provider: k8sProvider,
            keyVaultUri,
        });
    });

const kubeletObjectId = aks.cluster.identityProfile.apply((identityProfile) => identityProfile?.kubeletidentity?.objectId ?? "");
const hubAcrId = pulumi
    .output(hub.getOutput("acrId"))
    .apply((value) => (typeof value === "string" && value.length > 0 ? value : hubAcrResourceId));

configureRbac({
    spokeResourceGroupId: networking.resourceGroup.id,
    aksClusterId: aks.cluster.id,
    aksKubeletObjectId: kubeletObjectId,
    namespaces: namespaceSpecs,
    opcoPlatformGroupObjectId,
    opcoReadOnlyGroupObjectId,
    namespaceUserGroupObjectIds,
    hubAcrResourceId: hubAcrId,
});

configureMonitoring({
    resourceGroupName: networking.resourceGroup.name,
    logAnalyticsWorkspaceId: hub.requireOutput("logAnalyticsWorkspaceId"),
    aks: aks.cluster,
    paymentsPostgres: databases.paymentsPostgres,
    riskPostgres: databases.riskPostgres,
    wealthCosmos: databases.wealthCosmos,
    paymentsRedis: databases.paymentsRedis,
});

const outputs = buildOutputs({
    aks: aks.cluster,
    kubeconfig: aks.kubeconfig,
    paymentsPostgres: databases.paymentsPostgres,
    riskPostgres: databases.riskPostgres,
    wealthCosmos: databases.wealthCosmos,
    paymentsRedis: databases.paymentsRedis,
});

export const aksClusterName = outputs.aksClusterName;
export const kubeconfig = outputs.kubeconfig;
export const paymentsPostgresFqdn = outputs.paymentsPostgresFqdn;
export const riskPostgresFqdn = outputs.riskPostgresFqdn;
export const wealthCosmosEndpoint = outputs.wealthCosmosEndpoint;
export const paymentsRedisEndpoint = outputs.paymentsRedisEndpoint;
export const deployedEnvironment = environment;
