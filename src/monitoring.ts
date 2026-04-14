import * as cache from "@pulumi/azure-native/cache";
import * as pulumi from "@pulumi/pulumi";
import * as insights from "@pulumi/azure-native/insights";
import * as containerservice from "@pulumi/azure-native/containerservice";
import * as documentdb from "@pulumi/azure-native/documentdb";
import * as dbforpostgresql from "@pulumi/azure-native/dbforpostgresql";

export function configureMonitoring(args: {
    resourceGroupName: pulumi.Input<string>;
    logAnalyticsWorkspaceId: pulumi.Input<string>;
    aks: containerservice.ManagedCluster;
    paymentsPostgres: dbforpostgresql.Server;
    riskPostgres: dbforpostgresql.Server;
    wealthCosmos: documentdb.DatabaseAccount;
    paymentsRedis: cache.RedisEnterprise;
}): void {
    const monitoredResources = [
        { name: "diag-aks-acme-fsi-prod", id: args.aks.id },
        { name: "diag-psql-acme-fsi-payments-prod", id: args.paymentsPostgres.id },
        { name: "diag-psql-acme-fsi-risk-prod", id: args.riskPostgres.id },
        { name: "diag-cosmos-acme-fsi-wealth-prod", id: args.wealthCosmos.id },
        { name: "diag-redis-acme-fsi-payments-prod", id: args.paymentsRedis.id },
    ];

    for (const monitored of monitoredResources) {
        new insights.DiagnosticSetting(monitored.name, {
            resourceUri: monitored.id,
            workspaceId: args.logAnalyticsWorkspaceId,
            logs: [{ categoryGroup: "allLogs", enabled: true }],
            metrics: [{ category: "AllMetrics", enabled: true }],
        });
    }
}
