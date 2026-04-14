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
export const paymentsDbAdminUser = config.get("paymentsDbAdminUser") ?? "acmepayments";
export const riskDbAdminUser = config.get("riskDbAdminUser") ?? "acmerisk";
export const paymentsDbAdminPassword = config.requireSecret("paymentsDbAdminPassword");
export const riskDbAdminPassword = config.requireSecret("riskDbAdminPassword");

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

