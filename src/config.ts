import * as pulumi from "@pulumi/pulumi";

export interface HubOutputs {
    hubVnetId: pulumi.Output<string>;
    hubResourceGroupName: pulumi.Output<string>;
    keyVaultUri: pulumi.Output<string>;
    acrLoginServer: pulumi.Output<string>;
    logAnalyticsWorkspaceId: pulumi.Output<string>;
    privateDnsZoneIds: pulumi.Output<Record<string, string>>;
}

export interface NamespaceSpec {
    name: string;
    description: string;
    pci?: boolean;
    gpu?: boolean;
}

const config = new pulumi.Config();

export const environment = config.get("environment") ?? "prod";
export const location = config.get("location") ?? "eastus2";
export const hubStackRef = config.get("hubStackRef") ?? "acme-corp/hub/prod";
export const hubFirewallPrivateIp = config.get("hubFirewallPrivateIp") ?? "10.0.1.4";
export const hubAcrResourceId =
    config.get("hubAcrResourceId") ??
    "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-acme-hub-prod/providers/Microsoft.ContainerRegistry/registries/acracmehubprod";
export const paymentsDbAdminUser = config.get("paymentsDbAdminUser") ?? "acmepayments";
export const riskDbAdminUser = config.get("riskDbAdminUser") ?? "acmerisk";
export const paymentsDbAdminPassword = config.requireSecret("paymentsDbAdminPassword");
export const riskDbAdminPassword = config.requireSecret("riskDbAdminPassword");
export const opcoPlatformGroupObjectId = config.get("opcoPlatformGroupObjectId") ?? "11111111-1111-1111-1111-111111111111";
export const opcoReadOnlyGroupObjectId = config.get("opcoReadOnlyGroupObjectId") ?? "22222222-2222-2222-2222-222222222222";
export const namespaceUserGroupObjectIds =
    config.getObject<Record<string, string>>("namespaceUserGroupObjectIds") ?? {};
export const approvedPciIngressNamespaces = config.getObject<string[]>("approvedPciIngressNamespaces") ?? ["ingress-nginx"];

export const spokeResourceGroupName = `rg-acme-fsi-${environment}`;
export const spokeVnetName = `vnet-acme-fsi-${environment}`;
export const spokeVnetCidr = "10.1.0.0/16";
export const subnetCidrs = {
    aksSystem: "10.1.0.0/22",
    aksWorkload: "10.1.4.0/22",
    aksGpu: "10.1.8.0/22",
    databases: "10.1.16.0/24",
    privateEndpoints: "10.1.17.0/24",
};

export const databasePrivateEndpointCidrs = [subnetCidrs.privateEndpoints];
export const databaseEgressPorts = [5432, 6379, 27017];

export const namespaces: NamespaceSpec[] = [
    { name: "core-banking", description: "Core Banking Platform (Java 17/Spring Boot 3, Oracle 19c)" },
    { name: "payments", description: "Payments Gateway (Java/Spring, PostgreSQL, Redis, Kafka)", pci: true },
    { name: "risk-engine", description: "Risk Engine (Python/FastAPI, PostgreSQL)", gpu: true },
    { name: "regulatory", description: "Regulatory Reporting (Java/Spring Batch, Oracle 19c)" },
    { name: "wealth-mgmt", description: "Wealth Management Portal (React + Node.js BFF, MongoDB)" },
    { name: "data-warehouse", description: "Data Warehouse (Airflow + dbt, Snowflake external)" },
];

export const tags: Record<string, string> = {
    application: "acme-fsi",
    environment,
    managedBy: "pulumi",
    workload: "financial-services",
};
