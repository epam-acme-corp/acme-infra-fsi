import * as pulumi from "@pulumi/pulumi";
import * as cache from "@pulumi/azure-native/cache";
import * as documentdb from "@pulumi/azure-native/documentdb";
import * as network from "@pulumi/azure-native/network";
import * as postgresql from "@pulumi/azure-native/dbforpostgresql";
import { location, paymentsDbAdminPassword, paymentsDbAdminUser, riskDbAdminPassword, riskDbAdminUser, tags } from "./config";
import type { NetworkingResources } from "./networking";

export interface DatabaseResources {
    paymentsPostgres: postgresql.Server;
    riskPostgres: postgresql.Server;
    wealthCosmos: documentdb.DatabaseAccount;
    paymentsRedis: cache.RedisEnterprise;
}

export function createDatabases(args: {
    networking: NetworkingResources;
    privateDnsZoneIds: pulumi.Input<Record<string, string>>;
}): DatabaseResources {
    const postgresDnsZoneId = pulumi.output(args.privateDnsZoneIds).apply((m) => m.postgres ?? "");

    const paymentsPostgres = new postgresql.Server("psql-acme-fsi-payments-prod", {
        resourceGroupName: args.networking.resourceGroup.name,
        serverName: "psql-acme-fsi-payments-prod",
        location,
        createMode: "Default",
        version: "15",
        administratorLogin: paymentsDbAdminUser,
        administratorLoginPassword: paymentsDbAdminPassword,
        storage: { storageSizeGB: 128 },
        sku: { name: "Standard_D4s_v3", tier: "GeneralPurpose" },
        network: {
            delegatedSubnetResourceId: args.networking.subnets.databases.id,
            privateDnsZoneArmResourceId: postgresDnsZoneId,
        },
        backup: { backupRetentionDays: 14, geoRedundantBackup: "Disabled" },
        highAvailability: { mode: "SameZone" },
        tags,
    });

    const riskPostgres = new postgresql.Server("psql-acme-fsi-risk-prod", {
        resourceGroupName: args.networking.resourceGroup.name,
        serverName: "psql-acme-fsi-risk-prod",
        location,
        createMode: "Default",
        version: "15",
        administratorLogin: riskDbAdminUser,
        administratorLoginPassword: riskDbAdminPassword,
        storage: { storageSizeGB: 128 },
        sku: { name: "Standard_D4s_v3", tier: "GeneralPurpose" },
        network: {
            delegatedSubnetResourceId: args.networking.subnets.databases.id,
            privateDnsZoneArmResourceId: postgresDnsZoneId,
        },
        backup: { backupRetentionDays: 14, geoRedundantBackup: "Disabled" },
        highAvailability: { mode: "SameZone" },
        tags,
    });

    const wealthCosmos = new documentdb.DatabaseAccount("cosmos-acme-fsi-wealth-prod", {
        accountName: "cosmos-acme-fsi-wealth-prod",
        resourceGroupName: args.networking.resourceGroup.name,
        location,
        databaseAccountOfferType: "Standard",
        kind: "MongoDB",
        locations: [{ locationName: location, failoverPriority: 0, isZoneRedundant: false }],
        capabilities: [{ name: "EnableMongo" }],
        apiProperties: { serverVersion: "7.0" },
        publicNetworkAccess: "Disabled",
        consistencyPolicy: {
            defaultConsistencyLevel: "Session",
        },
        tags,
    });

    const paymentsRedis = new cache.RedisEnterprise("redis-acme-fsi-payments-prod", {
        clusterName: "redis-acme-fsi-payments-prod",
        resourceGroupName: args.networking.resourceGroup.name,
        location,
        sku: {
            name: "Enterprise_E10",
            capacity: 2,
        },
        minimumTlsVersion: "1.2",
        tags,
    });

    new cache.Database("redis-acme-fsi-payments-db", {
        clusterName: paymentsRedis.name,
        resourceGroupName: args.networking.resourceGroup.name,
        databaseName: "default",
        clientProtocol: "Encrypted",
        clusteringPolicy: "EnterpriseCluster",
        evictionPolicy: "NoEviction",
        modules: [],
    });

    new network.PrivateEndpoint("pe-psql-acme-fsi-payments-prod", {
        privateEndpointName: "pe-psql-acme-fsi-payments-prod",
        resourceGroupName: args.networking.resourceGroup.name,
        location,
        subnet: { id: args.networking.subnets.privateEndpoints.id },
        privateLinkServiceConnections: [
            {
                name: "payments-postgres-connection",
                privateLinkServiceId: paymentsPostgres.id,
                groupIds: ["postgresqlServer"],
            },
        ],
        tags,
    });

    new network.PrivateEndpoint("pe-psql-acme-fsi-risk-prod", {
        privateEndpointName: "pe-psql-acme-fsi-risk-prod",
        resourceGroupName: args.networking.resourceGroup.name,
        location,
        subnet: { id: args.networking.subnets.privateEndpoints.id },
        privateLinkServiceConnections: [
            {
                name: "risk-postgres-connection",
                privateLinkServiceId: riskPostgres.id,
                groupIds: ["postgresqlServer"],
            },
        ],
        tags,
    });

    new network.PrivateEndpoint("pe-cosmos-acme-fsi-wealth-prod", {
        privateEndpointName: "pe-cosmos-acme-fsi-wealth-prod",
        resourceGroupName: args.networking.resourceGroup.name,
        location,
        subnet: { id: args.networking.subnets.privateEndpoints.id },
        privateLinkServiceConnections: [
            {
                name: "wealth-cosmos-connection",
                privateLinkServiceId: wealthCosmos.id,
                groupIds: ["MongoDB"],
            },
        ],
        tags,
    });

    new network.PrivateEndpoint("pe-redis-acme-fsi-payments-prod", {
        privateEndpointName: "pe-redis-acme-fsi-payments-prod",
        resourceGroupName: args.networking.resourceGroup.name,
        location,
        subnet: { id: args.networking.subnets.privateEndpoints.id },
        privateLinkServiceConnections: [
            {
                name: "payments-redis-connection",
                privateLinkServiceId: paymentsRedis.id,
                groupIds: ["redisEnterprise"],
            },
        ],
        tags,
    });

    // Oracle 19c remains on-prem/IaaS by platform design and is intentionally not provisioned in this module.
    return { paymentsPostgres, riskPostgres, wealthCosmos, paymentsRedis };
}
