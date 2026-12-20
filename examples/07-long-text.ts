// Stress test for long names, deep paths and huge unions: everything should stay readable.
type Permission =
  | "organization.billing.invoices.read"
  | "organization.billing.invoices.write"
  | "organization.billing.subscriptions.manage"
  | "organization.members.invite"
  | "organization.members.remove"
  | "organization.members.roles.assign"
  | "projects.settings.integrations.webhooks.create"
  | "projects.settings.integrations.webhooks.delete"
  | "projects.deployments.production.rollback"
  | "projects.deployments.preview.promote";

interface WorkspaceConfiguration {
  organizationDisplayNameForInvoicesAndLegalDocuments: string;
  defaultNotificationDeliveryPreferences: {
    emailDigestFrequencyInHours: number;
    channelSpecificOverrides: {
      slackWorkspaceIdentifier: string;
      escalationPolicyIdentifier: string;
      mutedUntilTimestamp: number;
    };
  };
  permissions: Permission[];
  featureFlagsWithPerEnvironmentRolloutPercentages: Record<
    string,
    { production: number; staging: number; development: number }
  >;
}

declare const incoming: {
  organizationDisplayNameForInvoicesAndLegalDocuments: number;
  defaultNotificationDeliveryPreferences: {
    emailDigestFrequencyInHours: string;
    channelSpecificOverrides: {
      slackWorkspaceIdentifier: string;
      escalationPolicyId: string;
    };
  };
  permissions: (
    | "organization.billing.invoices.read"
    | "organization.billing.invoices.delete"
  )[];
  featureFlagsWithPerEnvironmentRolloutPercentages: Record<
    string,
    { production: number; staging: string }
  >;
};

export const config: WorkspaceConfiguration = incoming;
