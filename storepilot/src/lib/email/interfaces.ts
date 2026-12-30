/**
 * Provider-independent email interfaces.
 * MVP preserves merchants' existing external email providers (Google Workspace,
 * Microsoft 365, Zoho Mail, custom MX).
 * Hosted mailbox provisioning and forwarding are deferred to Phase 6.
 */

import type { DnsRecordSnapshot } from "@/lib/domains/interfaces";

export interface EmailHostingProvider {
  createMailbox(input: {
    domain: string;
    localPart: string;
    quotaMb: number;
  }): Promise<{ providerMailboxRef: string; address: string }>;
  suspendMailbox(providerMailboxRef: string): Promise<void>;
  deleteMailbox(providerMailboxRef: string): Promise<void>;
  getRequiredDnsRecords(domain: string): Promise<DnsRecordSnapshot[]>;
}

export interface EmailForwardingProvider {
  createRule(input: {
    domain: string;
    sourceAddress: string;
    destinationAddress: string;
  }): Promise<{ providerRuleRef: string; verified: boolean }>;
  toggleRule(providerRuleRef: string, active: boolean): Promise<void>;
  deleteRule(providerRuleRef: string): Promise<void>;
}

export interface TransactionalEmailProvider {
  send(input: {
    to: string;
    subject: string;
    html: string;
    text: string;
    replyTo?: string;
  }): Promise<{ messageId: string }>;
}
