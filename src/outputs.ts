import * as cache from "@pulumi/azure-native/cache";
import * as pulumi from "@pulumi/pulumi";
import * as containerservice from "@pulumi/azure-native/containerservice";
import * as documentdb from "@pulumi/azure-native/documentdb";
import * as dbforpostgresql from "@pulumi/azure-native/dbforpostgresql";

export function buildOutputs(args: {
    aks: containerservice.ManagedCluster;
    kubeconfig: pulumi.Output<string>;
    paymentsPostgres: dbforpostgresql.Server;
    riskPostgres: dbforpostgresql.Server;
    wealthCosmos: documentdb.DatabaseAccount;
    paymentsRedis: cache.RedisEnterprise;
}) {
    return {
        aksClusterName: args.aks.name,
        kubeconfig: pulumi.secret(args.kubeconfig),
        paymentsPostgresFqdn: args.paymentsPostgres.fullyQualifiedDomainName,
        riskPostgresFqdn: args.riskPostgres.fullyQualifiedDomainName,
        wealthCosmosEndpoint: args.wealthCosmos.documentEndpoint,
        paymentsRedisEndpoint: args.paymentsRedis.hostName,
    };
}
