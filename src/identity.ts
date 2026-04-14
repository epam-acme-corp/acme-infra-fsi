import * as crypto from "crypto";
import * as pulumi from "@pulumi/pulumi";
import * as authorization from "@pulumi/azure-native/authorization";
import * as containerservice from "@pulumi/azure-native/containerservice";
import * as keyvault from "@pulumi/azure-native/keyvault";
import * as managedidentity from "@pulumi/azure-native/managedidentity";
import * as containerregistry from "@pulumi/azure-native/containerregistry";
import { location, namespaces, tags } from "./config";
import type { NetworkingResources } from "./networking";

const acrPullRoleDefinitionId = "7f951dda-4ed3-4680-a7ca-43fe172d538d";
const keyVaultSecretsUserRoleDefinitionId = "4633458b-17de-408a-b874-0445c86b69e6";

function deterministicGuid(seed: string): string {
    const hex = crypto.createHash("md5").update(seed).digest("hex");
    return `${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20, 32)}`;
}

function keyVaultNameFromUri(uri: string): string {
    return uri.replace("https://", "").split(".")[0];
}

function acrNameFromLoginServer(loginServer: string): string {
    return loginServer.split(".")[0];
}

export interface IdentityResources {
    identities: Record<string, managedidentity.UserAssignedIdentity>;
}

export function createManagedIdentities(args: {
    networking: NetworkingResources;
    aksCluster: containerservice.ManagedCluster;
    aksOidcIssuerUrl: pulumi.Input<string>;
    hubResourceGroupName: pulumi.Input<string>;
    keyVaultUri: pulumi.Input<string>;
    acrLoginServer: pulumi.Input<string>;
}): IdentityResources {
    const keyVault = pulumi
        .all([args.hubResourceGroupName, args.keyVaultUri])
        .apply(([hubRg, keyVaultUri]) =>
            keyvault.getVaultOutput({
                resourceGroupName: hubRg,
                vaultName: keyVaultNameFromUri(keyVaultUri),
            }),
        );

    const acr = pulumi
        .all([args.hubResourceGroupName, args.acrLoginServer])
        .apply(([hubRg, acrLoginServer]) =>
            containerregistry.getRegistryOutput({
                resourceGroupName: hubRg,
                registryName: acrNameFromLoginServer(acrLoginServer),
            }),
        );

    const identities: Record<string, managedidentity.UserAssignedIdentity> = {};

    for (const ns of namespaces) {
        const identityName = `id-acme-fsi-${ns.name}`;
        const identity = new managedidentity.UserAssignedIdentity(identityName, {
            resourceGroupName: args.networking.resourceGroup.name,
            resourceName: identityName,
            location,
            tags,
        });
        identities[ns.name] = identity;

        new managedidentity.FederatedIdentityCredential(`${identityName}-fic`, {
            resourceGroupName: args.networking.resourceGroup.name,
            resourceName: identity.name,
            federatedIdentityCredentialResourceName: `${identityName}-aks`,
            audiences: ["api://AzureADTokenExchange"],
            issuer: args.aksOidcIssuerUrl,
            subject: `system:serviceaccount:${ns.name}:workload-identity`,
        });

        new authorization.RoleAssignment(`${identityName}-kv-role`, {
            principalId: identity.principalId,
            principalType: "ServicePrincipal",
            scope: keyVault.id,
            roleDefinitionId: keyVault.id.apply(
                (scopeId) => `${scopeId}/providers/Microsoft.Authorization/roleDefinitions/${keyVaultSecretsUserRoleDefinitionId}`,
            ),
            roleAssignmentName: pulumi
                .all([identity.principalId, keyVault.id])
                .apply(([principalId, scope]) => deterministicGuid(`${principalId}:${scope}:kv`)),
        });

        new authorization.RoleAssignment(`${identityName}-acr-role`, {
            principalId: identity.principalId,
            principalType: "ServicePrincipal",
            scope: acr.id,
            roleDefinitionId: acr.id.apply(
                (scopeId) => `${scopeId}/providers/Microsoft.Authorization/roleDefinitions/${acrPullRoleDefinitionId}`,
            ),
            roleAssignmentName: pulumi
                .all([identity.principalId, acr.id])
                .apply(([principalId, scope]) => deterministicGuid(`${principalId}:${scope}:acr`)),
        });
    }

    return { identities };
}

