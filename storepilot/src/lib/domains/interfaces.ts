/**
 * Provider-independent domain & hosting interfaces.
 * Phase 1 defines the contracts only.
 * Phase 5 implements HostingDomainProvider (Vercel) & DnsInspectorProvider.
 * Phase 6 implements DomainRegistrarProvider once a commercial partner is active.
 */

export interface DnsRecordSnapshot {
  type: "A" | "AAAA" | "CNAME" | "MX" | "TXT" | "NS";
  name: string;
  value: string;
  ttl?: number;
  priority?: number;
}

export interface EmailProviderDetection {
  provider: "google_workspace" | "microsoft_365" | "zoho_mail" | "custom_mx" | "none";
  protectedRecords: DnsRecordSnapshot[];
}

export interface HostingDomainResult {
  providerRef: string;
  hostname: string;
  verified: boolean;
  sslStatus: "none" | "pending" | "active" | "failed";
  requiredRecords: DnsRecordSnapshot[];
}

export interface HostingDomainProvider {
  attachHostname(hostname: string): Promise<HostingDomainResult>;
  getHostnameStatus(hostname: string): Promise<HostingDomainResult>;
  removeHostname(hostname: string): Promise<void>;
}

export interface DnsInspectorProvider {
  lookupRecords(
    hostname: string,
    types: Array<DnsRecordSnapshot["type"]>,
  ): Promise<DnsRecordSnapshot[]>;
  detectEmailProvider(records: DnsRecordSnapshot[]): EmailProviderDetection;
}

export interface DomainRegistrarProvider {
  checkAvailability(domain: string): Promise<{ available: boolean; premium: boolean }>;
  registerDomain(input: {
    domain: string;
    years: number;
    registrantContactRef: string;
  }): Promise<{ registrarRef: string; expiresAt: string }>;
  renewDomain(registrarRef: string, years: number): Promise<{ expiresAt: string }>;
}
