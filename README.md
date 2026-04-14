# acme-infra-fsi

Pulumi TypeScript infrastructure for the Acme Financial Services spoke on Azure.

## Architecture

This repository provisions a production spoke connected to the shared hub (`acme-corp/hub/prod`) through `pulumi.StackReference`.

### Networking
- Spoke VNet: `10.1.0.0/16`
- Subnets:
  - `snet-aks-system` (`10.1.0.0/22`)
  - `snet-aks-workload` (`10.1.4.0/22`)
  - `snet-aks-gpu` (`10.1.8.0/22`)
  - `snet-databases` (`10.1.16.0/24`)
  - `snet-private-endpoints` (`10.1.17.0/24`)
- Bi-directional peering with the hub VNet

### AKS
- Cluster: `aks-acme-fsi-prod`
- Kubernetes: `1.30`
- Azure CNI Overlay + Workload Identity + OIDC
- Azure Linux pools:
  - `system` (D4s v5, 2-5, `CriticalAddonsOnly=true:NoSchedule`)
  - `workload` (D8s v5, 3-10)
  - `gpu` (NC6s v3, 1-3)
  - `pci` (D4s v5, 2-4, `pci-dss=true:NoSchedule`)
- CSI Secrets Store driver enabled
- Container Insights to hub Log Analytics workspace

### Namespaces
Each namespace includes a `ResourceQuota` and a default-deny `NetworkPolicy`.

1. `core-banking`
2. `payments` (PCI zone)
3. `risk-engine` (GPU workloads)
4. `regulatory`
5. `wealth-mgmt`
6. `data-warehouse`

### Data Services
- PostgreSQL Flexible Server:
  - `psql-acme-fsi-payments-prod`
  - `psql-acme-fsi-risk-prod`
- Cosmos DB Mongo API:
  - `cosmos-acme-fsi-wealth-prod`
- Redis Enterprise:
  - `redis-acme-fsi-payments-prod`
- Oracle 19c remains on-prem/IaaS and is intentionally not provisioned.
- Private Endpoints are deployed in `snet-private-endpoints`.

### Managed Identities
One workload identity per namespace:
- `id-acme-fsi-core-banking`
- `id-acme-fsi-payments`
- `id-acme-fsi-risk`
- `id-acme-fsi-regulatory`
- `id-acme-fsi-wealth`
- `id-acme-fsi-data-warehouse`

Role assignments:
- Key Vault Secrets User
- AcrPull

## Hub Stack Outputs Consumed

`new pulumi.StackReference("acme-corp/hub/prod")` (configurable via `hubStackRef`) is used to consume:
- `hubVnetId`
- `hubResourceGroupName`
- `keyVaultUri`
- `acrLoginServer`
- `logAnalyticsWorkspaceId`
- `privateDnsZoneIds`

## Repository Structure

```text
acme-infra-fsi/
├── Pulumi.yaml
├── Pulumi.prod.yaml
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts
│   ├── config.ts
│   ├── networking.ts
│   ├── aks.ts
│   ├── namespaces.ts
│   ├── databases.ts
│   ├── identity.ts
│   ├── security.ts
│   ├── monitoring.ts
│   └── outputs.ts
└── .github/workflows/pulumi.yml
```

## Setup

1. Install dependencies:
   - `npm install`
2. Set secret config values:
   - `pulumi config set --secret paymentsDbAdminPassword <value> --stack prod`
   - `pulumi config set --secret riskDbAdminPassword <value> --stack prod`
3. Validate TypeScript:
   - `npx tsc --noEmit`
4. Preview infrastructure changes:
   - `pulumi preview --stack prod`

## Security Notes

- Private networking is used for database access and peering.
- Workload Identity is used for namespace-level access to Azure resources.
- CSI Secrets Store driver is enabled for secure secret retrieval.

## State Management

This repository stores Pulumi state in Azure Blob Storage using:

```yaml
backend:
  url: azblob://pulumi-state
```

Initial backend provisioning is managed in `epam-acme-corp/acme-infra-bootstrap`.

Set this environment variable in local shells and CI:

```bash
export AZURE_STORAGE_ACCOUNT=stacmestateprod
```
