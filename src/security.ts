import * as k8s from "@pulumi/kubernetes";
import { namespaces } from "./config";
import type { IdentityResources } from "./identity";

export function configureSecurity(args: {
    provider: k8s.Provider;
    keyVaultUri: string;
    identities: IdentityResources["identities"];
}): void {
    for (const ns of namespaces) {
        const identity = args.identities[ns.name];

        new k8s.core.v1.ServiceAccount(`${ns.name}-workload-identity`, {
            metadata: {
                namespace: ns.name,
                name: "workload-identity",
                annotations: {
                    "azure.workload.identity/client-id": identity.clientId,
                },
                labels: {
                    "azure.workload.identity/use": "true",
                },
            },
        }, { provider: args.provider });

        new k8s.apiextensions.CustomResource(`${ns.name}-spc`, {
            apiVersion: "secrets-store.csi.x-k8s.io/v1",
            kind: "SecretProviderClass",
            metadata: {
                name: "akv-secrets",
                namespace: ns.name,
            },
            spec: {
                provider: "azure",
                parameters: {
                    usePodIdentity: "false",
                    useVMManagedIdentity: "false",
                    clientID: identity.clientId,
                    keyvaultName: args.keyVaultUri.replace("https://", "").split(".")[0],
                    tenantId: "00000000-0000-0000-0000-000000000000",
                    objects: "array: []",
                },
            },
        }, { provider: args.provider });
    }
}

