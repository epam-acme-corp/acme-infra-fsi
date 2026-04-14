import * as crypto from "crypto";
import * as authorization from "@pulumi/azure-native/authorization";
import * as pulumi from "@pulumi/pulumi";
import type { NamespaceSpec } from "./config";

const aksClusterAdminRoleDefinitionId = "0ab0b1a8-8aac-4efd-b8c2-3ee1fb270be8";
const aksClusterUserRoleDefinitionId = "4abbcc35-e782-43d8-92c5-2d3f1bd2253f";
const readerRoleDefinitionId = "acdd72a7-3385-48ef-bd42-f606fba81ae7";
const acrPullRoleDefinitionId = "7f951dda-4ed3-4680-a7ca-43fe172d538d";

function deterministicGuid(seed: string): string {
    const hex = crypto.createHash("md5").update(seed).digest("hex");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function roleDefinitionId(scope: pulumi.Input<string>, roleId: string): pulumi.Output<string> {
    return pulumi.output(scope).apply((scopeId) => `${scopeId}/providers/Microsoft.Authorization/roleDefinitions/${roleId}`);
}

export function configureRbac(args: {
    spokeResourceGroupId: pulumi.Input<string>;
    aksClusterId: pulumi.Input<string>;
    aksKubeletObjectId: pulumi.Input<string>;
    namespaces: NamespaceSpec[];
    opcoPlatformGroupObjectId: string;
    opcoReadOnlyGroupObjectId: string;
    namespaceUserGroupObjectIds: Record<string, string>;
    hubAcrResourceId: pulumi.Input<string>;
}): void {
    new authorization.RoleAssignment("ra-fsi-aks-cluster-admin", {
        principalId: args.opcoPlatformGroupObjectId,
        principalType: "Group",
        scope: args.aksClusterId,
        roleDefinitionId: roleDefinitionId(args.aksClusterId, aksClusterAdminRoleDefinitionId),
        roleAssignmentName: deterministicGuid("fsi-aks-cluster-admin"),
    });

    new authorization.RoleAssignment("ra-fsi-rg-reader", {
        principalId: args.opcoReadOnlyGroupObjectId,
        principalType: "Group",
        scope: args.spokeResourceGroupId,
        roleDefinitionId: roleDefinitionId(args.spokeResourceGroupId, readerRoleDefinitionId),
        roleAssignmentName: deterministicGuid("fsi-rg-reader"),
    });

    for (const namespaceSpec of args.namespaces) {
        const principalId =
            args.namespaceUserGroupObjectIds[namespaceSpec.name] ?? "33333333-3333-3333-3333-333333333333";

        new authorization.RoleAssignment(`ra-${namespaceSpec.name}-aks-user`, {
            principalId,
            principalType: "Group",
            scope: args.aksClusterId,
            roleDefinitionId: roleDefinitionId(args.aksClusterId, aksClusterUserRoleDefinitionId),
            roleAssignmentName: deterministicGuid(`fsi-${namespaceSpec.name}-aks-user`),
            description: `AKS cluster user role for ${namespaceSpec.name} namespace operator group.`,
        });
    }

    new authorization.RoleAssignment("ra-fsi-kubelet-acrpull", {
        principalId: args.aksKubeletObjectId,
        principalType: "ServicePrincipal",
        scope: args.hubAcrResourceId,
        roleDefinitionId: roleDefinitionId(args.hubAcrResourceId, acrPullRoleDefinitionId),
        roleAssignmentName: deterministicGuid("fsi-kubelet-acrpull"),
    });
}
