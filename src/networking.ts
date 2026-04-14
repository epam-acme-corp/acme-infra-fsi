import * as pulumi from "@pulumi/pulumi";
import * as network from "@pulumi/azure-native/network";
import * as resources from "@pulumi/azure-native/resources";
import { location, spokeResourceGroupName, spokeVnetCidr, spokeVnetName, subnetCidrs, tags } from "./config";

export interface NetworkingResources {
    resourceGroup: resources.ResourceGroup;
    vnet: network.VirtualNetwork;
    subnets: {
        aksSystem: network.Subnet;
        aksWorkload: network.Subnet;
        aksGpu: network.Subnet;
        databases: network.Subnet;
        privateEndpoints: network.Subnet;
    };
}

function vnetNameFromId(vnetId: string): string {
    const segments = vnetId.split("/");
    return segments[segments.length - 1];
}

export function createNetworking(args: {
    hubVnetId: pulumi.Input<string>;
    hubResourceGroupName: pulumi.Input<string>;
}): NetworkingResources {
    const resourceGroup = new resources.ResourceGroup(spokeResourceGroupName, {
        resourceGroupName: spokeResourceGroupName,
        location,
        tags,
    });

    const vnet = new network.VirtualNetwork(spokeVnetName, {
        resourceGroupName: resourceGroup.name,
        virtualNetworkName: spokeVnetName,
        location,
        addressSpace: { addressPrefixes: [spokeVnetCidr] },
        tags,
    });

    const aksSystem = new network.Subnet("snet-aks-system", {
        resourceGroupName: resourceGroup.name,
        virtualNetworkName: vnet.name,
        subnetName: "snet-aks-system",
        addressPrefix: subnetCidrs.aksSystem,
    });

    const aksWorkload = new network.Subnet("snet-aks-workload", {
        resourceGroupName: resourceGroup.name,
        virtualNetworkName: vnet.name,
        subnetName: "snet-aks-workload",
        addressPrefix: subnetCidrs.aksWorkload,
    });

    const aksGpu = new network.Subnet("snet-aks-gpu", {
        resourceGroupName: resourceGroup.name,
        virtualNetworkName: vnet.name,
        subnetName: "snet-aks-gpu",
        addressPrefix: subnetCidrs.aksGpu,
    });

    const databases = new network.Subnet("snet-databases", {
        resourceGroupName: resourceGroup.name,
        virtualNetworkName: vnet.name,
        subnetName: "snet-databases",
        addressPrefix: subnetCidrs.databases,
        delegations: [
            {
                name: "postgresDelegation",
                serviceName: "Microsoft.DBforPostgreSQL/flexibleServers",
            },
        ],
    });

    const privateEndpoints = new network.Subnet("snet-private-endpoints", {
        resourceGroupName: resourceGroup.name,
        virtualNetworkName: vnet.name,
        subnetName: "snet-private-endpoints",
        addressPrefix: subnetCidrs.privateEndpoints,
        privateEndpointNetworkPolicies: "Disabled",
    });

    const spokeToHub = new network.VirtualNetworkPeering("peer-spoke-to-hub", {
        virtualNetworkName: vnet.name,
        resourceGroupName: resourceGroup.name,
        virtualNetworkPeeringName: "peer-spoke-to-hub",
        remoteVirtualNetwork: { id: args.hubVnetId },
        allowVirtualNetworkAccess: true,
        allowForwardedTraffic: true,
        allowGatewayTransit: false,
        useRemoteGateways: false,
    });

    new network.VirtualNetworkPeering("peer-hub-to-spoke", {
        virtualNetworkName: pulumi.output(args.hubVnetId).apply(vnetNameFromId),
        resourceGroupName: args.hubResourceGroupName,
        virtualNetworkPeeringName: "peer-hub-to-fsi-spoke",
        remoteVirtualNetwork: { id: vnet.id },
        allowVirtualNetworkAccess: true,
        allowForwardedTraffic: true,
        allowGatewayTransit: false,
        useRemoteGateways: false,
    }, { dependsOn: [spokeToHub] });

    return {
        resourceGroup,
        vnet,
        subnets: { aksSystem, aksWorkload, aksGpu, databases, privateEndpoints },
    };
}

