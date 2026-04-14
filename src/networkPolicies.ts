import * as k8s from "@pulumi/kubernetes";
import type { NamespaceSpec } from "./config";

export function configureNetworkPolicies(args: {
    provider: k8s.Provider;
    namespaces: NamespaceSpec[];
    databasePrivateEndpointCidrs: string[];
    databaseEgressPorts: number[];
    hubFirewallPrivateIp: string;
    approvedPciIngressNamespaces: string[];
}): void {
    for (const namespaceSpec of args.namespaces) {
        new k8s.networking.v1.NetworkPolicy(`${namespaceSpec.name}-default-deny`, {
            metadata: { name: "default-deny", namespace: namespaceSpec.name },
            spec: {
                podSelector: {},
                policyTypes: ["Ingress", "Egress"],
            },
        }, { provider: args.provider });

        new k8s.networking.v1.NetworkPolicy(`${namespaceSpec.name}-allow-ingress-nginx`, {
            metadata: { name: "allow-ingress-nginx", namespace: namespaceSpec.name },
            spec: {
                podSelector: {},
                policyTypes: ["Ingress"],
                ingress: [
                    {
                        from: [
                            {
                                namespaceSelector: {
                                    matchLabels: {
                                        "kubernetes.io/metadata.name": "ingress-nginx",
                                    },
                                },
                            },
                        ],
                    },
                ],
            },
        }, { provider: args.provider });

        new k8s.networking.v1.NetworkPolicy(`${namespaceSpec.name}-allow-egress-platform`, {
            metadata: { name: "allow-egress-platform", namespace: namespaceSpec.name },
            spec: {
                podSelector: {},
                policyTypes: ["Egress"],
                egress: [
                    {
                        to: [
                            {
                                namespaceSelector: {
                                    matchLabels: {
                                        "kubernetes.io/metadata.name": "kube-system",
                                    },
                                },
                                podSelector: {
                                    matchLabels: {
                                        "k8s-app": "kube-dns",
                                    },
                                },
                            },
                        ],
                        ports: [
                            { protocol: "UDP", port: 53 },
                            { protocol: "TCP", port: 53 },
                        ],
                    },
                    ...args.databasePrivateEndpointCidrs.map((cidr) => ({
                        to: [{ ipBlock: { cidr } }],
                        ports: args.databaseEgressPorts.map((port) => ({ protocol: "TCP", port })),
                    })),
                    {
                        to: [{ ipBlock: { cidr: `${args.hubFirewallPrivateIp}/32` } }],
                        ports: [{ protocol: "TCP", port: 443 }],
                    },
                ],
            },
        }, { provider: args.provider });

        if (namespaceSpec.pci) {
            new k8s.networking.v1.NetworkPolicy(`${namespaceSpec.name}-pci-ingress`, {
                metadata: { name: "allow-pci-approved-namespaces", namespace: namespaceSpec.name },
                spec: {
                    podSelector: {},
                    policyTypes: ["Ingress"],
                    ingress: [
                        {
                            from: args.approvedPciIngressNamespaces.map((approvedNamespace) => ({
                                namespaceSelector: {
                                    matchLabels: {
                                        "kubernetes.io/metadata.name": approvedNamespace,
                                    },
                                },
                            })),
                        },
                    ],
                },
            }, { provider: args.provider });
        }
    }
}
