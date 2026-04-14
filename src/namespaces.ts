import * as k8s from "@pulumi/kubernetes";
import { NamespaceSpec } from "./config";

export function createNamespaces(args: {
    provider: k8s.Provider;
    namespaces: NamespaceSpec[];
}): k8s.core.v1.Namespace[] {
    return args.namespaces.map((ns) => {
        const namespace = new k8s.core.v1.Namespace(ns.name, {
            metadata: {
                name: ns.name,
                labels: {
                    "acme.com/business-domain": ns.name,
                    "acme.com/pci-zone": ns.pci ? "true" : "false",
                    "acme.com/gpu-workloads": ns.gpu ? "true" : "false",
                },
                annotations: {
                    "acme.com/description": ns.description,
                },
            },
        }, { provider: args.provider });

        new k8s.core.v1.ResourceQuota(`${ns.name}-quota`, {
            metadata: { name: "resource-quota", namespace: ns.name },
            spec: {
                hard: {
                    pods: "50",
                    requestsCpu: "20",
                    requestsMemory: "64Gi",
                    limitsCpu: "40",
                    limitsMemory: "128Gi",
                },
            },
        }, { provider: args.provider });

        new k8s.networking.v1.NetworkPolicy(`${ns.name}-default-deny`, {
            metadata: { name: "default-deny", namespace: ns.name },
            spec: {
                podSelector: {},
                policyTypes: ["Ingress", "Egress"],
            },
        }, { provider: args.provider });

        return namespace;
    });
}

