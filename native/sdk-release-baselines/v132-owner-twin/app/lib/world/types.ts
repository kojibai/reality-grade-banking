import type { Plan } from "@/app/lib/premium/plan";
import type { WorldTwinPortraitAtlasManifest } from "@/app/lib/world/twinPortraitAtlas";
import type { WorldTwinCognitionFrame, WorldTwinResponseProposal } from "@/app/lib/world/twinCognitionFrame";
import type { WorldConversationBookingProposal } from "@/app/lib/world/profileConversationBooking";
import type { WorldConversationContactReceipt } from "@/app/lib/world/profileConversationContact";

export type WorldTruthLayer = "canonical" | "live-delta" | "augmentation" | "experience";

export type WorldOwnerClass = "person" | "organization";

export type AvatarVisualStyle = "photoreal" | "illustrated" | "stylized-3d" | "sigil-born";

export type AgentMemoryScope = "none" | "session" | "relationship" | "venture";

export type AgentCapability =
  | "greet"
  | "converse"
  | "host-space"
  | "sell"
  | "negotiate"
  | "invest"
  | "coordinate"
  | "publish"
  | "settle"
  | "delegate";

export type AvatarManifest = {
  version: 1;
  avatarId: string;
  ownerUserId: string;
  revision: number;
  visualStyle: AvatarVisualStyle;
  sourceMediaReceizId: string | null;
  appearancePrompt: string;
  voiceProfileId: string | null;
  motionProfileId: string | null;
  isCurrent: boolean;
  createdAt: string;
  updatedAt: string;
  supersededAt: string | null;
  featureMap?: WorldTwinFaceFeatureMapView | null;
  featureMapAuthority?: WorldTwinFaceFeatureAuthorityView | null;
  featureMapSourceWidth?: number | null;
  featureMapSourceHeight?: number | null;
  portraitAtlas?: WorldTwinPortraitAtlasManifest | null;
};

export type AgentManifest = {
  version: 1;
  agentId: string;
  ownerUserId: string;
  avatarId: string | null;
  displayName: string;
  systemPersona: string;
  memoryScope: AgentMemoryScope;
  capabilities: AgentCapability[];
  permissionsVersion: string;
  updatedAt: string;
};

export type WorldPresenceState = {
  worldId: string;
  districtId: string;
  roomId: string | null;
  activity: string;
  updatedAt: string;
};

export type WorldDistrictManifest = {
  version: 1;
  districtId: string;
  slug: string;
  title: string;
  purpose: string;
  publicAccess: "open" | "gated" | "private";
  economicMode: "social" | "commerce" | "venture" | "governance";
};

export type WorldDistrictGrantRole = "member" | "publisher" | "steward";

export type WorldDistrictAccessView = {
  source: "public" | "plan" | "grant" | "restricted";
  grantRole: WorldDistrictGrantRole | null;
  plan: Plan | null;
  canEnter: boolean;
  canProjectPresence: boolean;
  canCreatePrivateVenture: boolean;
  canCreatePublicVenture: boolean;
  canManageDistrict: boolean;
  reason: string;
};

export type VentureManifest = {
  version: 1;
  ventureId: string;
  ownerUserId: string;
  districtId: string;
  title: string;
  treasuryWalletId: string;
  policyVersion: string;
  createdAt: string;
};

export type WorldActionReceipt = {
  version: 1;
  actionId: string;
  actorAgentId: string | null;
  ownerUserId: string;
  truthLayer: Exclude<WorldTruthLayer, "experience">;
  kind: "commerce" | "venture" | "presence-proof" | "publication" | "delegation";
  sourceRoute: string;
  sealedAt: string;
  kaiUpulse?: string | null;
  kaiBasis?: "KKSv1.0" | "legacy-chronos-projection" | null;
};

export type WorldDistrictView = WorldDistrictManifest & {
  id: string;
  internalId?: string | null;
  access?: WorldDistrictAccessView | null;
  residentCount: number;
  ventureCount: number;
  themeHue: string | null;
  updatedAt: string;
};

export type WorldAvatarView = AvatarManifest & {
  sourceImageUrl: string | null;
  avatarImageUrl: string;
  generationProvider: string;
  generationModel: string | null;
  generationPrompt: string;
};

export type WorldPublicAvatarView = Pick<
  WorldAvatarView,
  "avatarId" | "revision" | "visualStyle" | "avatarImageUrl" | "updatedAt" | "featureMap" | "featureMapAuthority" | "featureMapSourceWidth" | "featureMapSourceHeight" | "portraitAtlas"
>;

export type WorldAgentView = AgentManifest & {
  policy: Record<string, unknown>;
};

export type WorldVentureView = {
  id: string;
  ownerUserId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  ownerAvatarUrl: string | null;
  avatarImageUrl: string | null;
  districtId: string;
  districtSlug: string;
  title: string;
  slug: string;
  summary: string;
  visibility: "public" | "private";
  treasuryWalletId: string | null;
  policyVersion: string;
  createdAt: string;
  updatedAt: string;
};

export type WorldPresenceView = WorldPresenceState & {
  ownerUserId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  ownerAvatarUrl: string | null;
  avatarImageUrl: string | null;
};

export type WorldReceiptView = WorldActionReceipt & {
  actionLabel: string;
  createdAt: string;
  payload: Record<string, unknown>;
  trailSource?: "world-receipt" | "action-ledger";
  actionKind?: string | null;
  actionScope?: string | null;
  occurredAt?: string | null;
  ledgerSeq?: number | null;
  deterministicKey?: string | null;
  entryHash?: string | null;
  prevHash?: string | null;
  actorUserId?: string | null;
  subjectUserId?: string | null;
};

export type WorldPublicReceiptView = Pick<WorldReceiptView, "truthLayer" | "kind" | "actionLabel" | "createdAt">;

export type WorldPublicResidentView = {
  id: string;
  username: string;
  displayName: string;
  profilePath: string;
  profileAvatarUrl: string | null;
  avatarImageUrl: string | null;
  districtSlug: string | null;
  districtTitle: string | null;
  activity: string | null;
  updatedAt: string | null;
};

export type WorldPublicDistrictView = Pick<
  WorldDistrictView,
  "id" | "slug" | "title" | "purpose" | "publicAccess" | "economicMode" | "residentCount" | "ventureCount" | "themeHue" | "updatedAt"
>;

export type WorldPublicVentureView = {
  id: string;
  ownerUsername: string;
  ownerDisplayName: string;
  ownerAvatarUrl: string | null;
  avatarImageUrl: string | null;
  districtSlug: string;
  districtTitle: string | null;
  title: string;
  slug: string;
  summary: string;
  profilePath: string;
  createdAt: string;
  updatedAt: string;
};

export type WorldPublicPresenceView = {
  username: string;
  displayName: string;
  profilePath: string;
  profileAvatarUrl: string | null;
  avatarImageUrl: string | null;
  districtSlug: string;
  districtTitle: string | null;
  roomLabel: string | null;
  activity: string;
  updatedAt: string;
};

export type WorldProfileSummary = {
  userId: string;
  username: string;
  displayName: string;
  profileAvatarUrl: string | null;
  bannerUrl: string | null;
  plan: Plan;
};

export type WorldRuntimeRailStatusView = {
  policyEnabled: boolean;
  providerConfigured: boolean;
  telemetryConfigured: boolean;
  executable: boolean;
  detail: string;
};

export type WorldRuntimeReadinessView = {
  revenueOsLive: boolean;
  autopilotConfigured: boolean;
  providerWebhookConfigured: boolean;
  enrichmentConfigured: boolean;
  enrichmentConnected: boolean;
  replyClassifierConfigured: boolean;
  executableRailCount: number;
  trackedRailCount: number;
  email: WorldRuntimeRailStatusView;
  sms: WorldRuntimeRailStatusView;
  appWebhook: WorldRuntimeRailStatusView;
  summary: string;
};

export type WorldBootstrapView = {
  profile: WorldProfileSummary | null;
  avatar: WorldAvatarView | null;
  avatarHistory: WorldAvatarView[];
  agent: WorldAgentView | null;
  ventures: WorldVentureView[];
  presence: WorldPresenceView | null;
  receipts: WorldReceiptView[];
  districts: WorldDistrictView[];
  publicResidents: WorldPublicResidentView[];
  featuredVentures: WorldPublicVentureView[];
  runtimeReadiness?: WorldRuntimeReadinessView | null;
};

export type WorldLaunchpadHighlight = {
  label: string;
  value: string;
  detail: string;
};

export type WorldLaunchpadChecklistItem = {
  id: string;
  label: string;
  detail: string;
  done: boolean;
};

export type WorldLaunchpadVentureDraft = {
  title: string;
  summary: string;
  visibility: "public" | "private";
  districtId: string | null;
  districtSlug: string | null;
  districtTitle: string | null;
  rationale: string;
};

export type WorldLaunchpadPresenceDraft = {
  activity: string;
  roomLabel: string | null;
  districtId: string | null;
  districtSlug: string | null;
  districtTitle: string | null;
  rationale: string;
};

export type WorldLaunchpadView = {
  generatedAt: string;
  readinessScore: number;
  readinessLabel: string;
  readinessSummary: string;
  headline: string;
  subhead: string;
  recommendedDistrictId: string | null;
  recommendedDistrictSlug: string | null;
  recommendedDistrictTitle: string | null;
  recommendedDistrictReason: string;
  avatarBrief: {
    visualStyle: AvatarVisualStyle;
    prompt: string;
    rationale: string;
  };
  agentBrief: {
    displayName: string;
    systemPersona: string;
    memoryScope: AgentMemoryScope;
    capabilities: AgentCapability[];
    rationale: string;
  };
  ventureDrafts: WorldLaunchpadVentureDraft[];
  presenceDrafts: WorldLaunchpadPresenceDraft[];
  highlights: WorldLaunchpadHighlight[];
  checklist: WorldLaunchpadChecklistItem[];
  suggestedQuestions: string[];
};

export type WorldConciergeQuickAction = {
  kind: "district" | "avatar" | "agent" | "venture" | "presence";
  label: string;
  index?: number;
  districtId?: string | null;
  districtSlug?: string | null;
};

export type WorldConciergeTaskIntent = "research" | "outreach" | "analysis" | "operations";

export type WorldConciergeTaskStatus = "planning" | "running" | "blocked" | "completed" | "failed";

export type WorldConciergeTaskStageStatus = "pending" | "running" | "completed" | "blocked" | "failed";

export type WorldConciergeTaskLogTone = "info" | "success" | "warning" | "error";

export type WorldConciergeTaskLog = {
  id: string;
  message: string;
  tone: WorldConciergeTaskLogTone;
  createdAt: string;
};

export type WorldConciergeTaskStage = {
  id: string;
  label: string;
  detail: string;
  status: WorldConciergeTaskStageStatus;
  startedAt: string | null;
  completedAt: string | null;
};

export type WorldConciergeWorkAction = "review" | "continue" | "restart" | "send" | "archive";

export type WorldConciergeTaskRun = {
  workActions?: WorldConciergeWorkAction[];
  progressAvailable?: boolean;
  contactUpdates?: import('../contacts/server').ContactRecord[];
  contactImport?: {createdCount:number;updatedCount:number;importedCount:number};
  id: string;
  title: string;
  prompt: string;
  intent: WorldConciergeTaskIntent;
  status: WorldConciergeTaskStatus;
  summary: string;
  nextAction: string | null;
  targetCount: number | null;
  channel: "email" | "sms" | "app-webhook" | null;
  startedAt: string;
  updatedAt: string;
  contactsSyncedAt: string | null;
  completedAt: string | null;
  stages: WorldConciergeTaskStage[];
  logs: WorldConciergeTaskLog[];
  previewLines: string[];
};

export type WorldConciergeReply = {
  message: string;
  source: "upstream" | "fallback";
  suggestedFollowUps: string[];
  quickActions: WorldConciergeQuickAction[];
};

export type WorldCampaignStatus = "draft" | "researching" | "ready" | "running" | "waiting" | "blocked" | "completed";

export type WorldCampaignChannel = "email" | "sms" | "app-webhook" | null;

export type WorldCampaignGoal = "intro" | "follow-up" | "proposal" | "reactivation" | "post-call" | "renewal";

export type WorldCampaignStepStatus = "pending" | "active" | "queued" | "completed" | "blocked";

export type WorldCampaignSequenceStepView = {
  key: string;
  label: string;
  detail: string;
  status: WorldCampaignStepStatus;
};

export type WorldCampaignMetricsView = {
  contactCount: number;
  reachableCount: number;
  missingChannelCount: number;
  deliveredCount: number;
  skippedCount: number;
  repliedCount: number;
  qualifiedCount: number;
  bookedCount: number;
  wonCount: number;
  revenueCents: number;
  followUpDueCount: number;
  hotLeadCount: number;
  staleCount: number;
  leadQualityScore: number;
  deliverabilityScore: number;
  momentumScore: number;
  autonomyScore: number;
};

export type WorldCampaignGradeView = {
  overallScore: number;
  label: string;
  detail: string;
};

export type WorldCampaignRunView = {
  id: string;
  kind: "research" | "dispatch" | "sequence" | "sync";
  status: "running" | "completed" | "blocked" | "failed";
  summary: string;
  createdAt: string;
};

export type WorldCampaignContactPreview = {
  id: string;
  contactsRecordId: string | null;
  savedToContacts: boolean;
  linkedUserId: string | null;
  fullName: string;
  company: string;
  role: string;
  email: string;
  phone: string;
  sourceScope: "contacts" | "platform" | "internet" | "manual";
  websiteUrl: string;
  linkedinUrl: string;
  status: "staged" | "sent" | "replied" | "qualified" | "booked" | "won" | "blocked" | "skipped";
  signal: string;
  nextAction: string;
  recommendedPrompt: string;
  lastActivityAt: string | null;
};

export type WorldCampaignSequenceContactView = {
  contactId: string;
  fullName: string;
  company: string;
  stepKey: string;
  stepLabel: string;
  dueAt: string | null;
  urgency: "due-now" | "next-up" | "waiting" | "blocked" | "paused";
  deliverability: "ready" | "partial" | "missing";
  detail: string;
  enrichmentHint: string;
  recommendedPrompt: string;
};

export type WorldCampaignInboxItemView = {
  contactId: string;
  fullName: string;
  company: string;
  conversationId: string | null;
  state: "awaiting-owner" | "waiting-on-contact" | "resolved";
  unread: boolean;
  preview: string;
  lastMessageAt: string;
  nextAction: string;
  recommendedPrompt: string;
};

export type WorldCampaignActivityEventView = {
  id: string;
  kind: "enrichment" | "provider" | "reply" | "commercial" | "system";
  provider: string | null;
  eventName: string;
  contactId: string | null;
  fullName: string;
  company: string;
  summary: string;
  detail: string;
  occurredAt: string;
};

export type WorldCampaignAutopilotView = {
  dueNowCount: number;
  nextUpCount: number;
  blockedCount: number;
  replyLaneCount: number;
  readyCount: number;
  summary: string;
};

export type WorldCampaignScheduleState = "off" | "scheduled" | "due-now" | "sleeping";

export type WorldCampaignScheduleView = {
  enabled: boolean;
  intervalHours: number;
  maxContactsPerPass: number;
  quietHoursStart: number;
  quietHoursEnd: number;
  timezone: string;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastHeartbeatAt: string | null;
  state: WorldCampaignScheduleState;
  summary: string;
};

export type WorldCampaignView = {
  id: string;
  title: string;
  objective: string;
  idealCustomerProfile: string;
  status: WorldCampaignStatus;
  manuallyClosed: boolean;
  closedAt: string | null;
  isArchived: boolean;
  archivedAt: string | null;
  channel: WorldCampaignChannel;
  goal: WorldCampaignGoal;
  latestRunSummary: string;
  nextAction: string;
  nextSequencePrompt: string;
  operatorSignal: string;
  autopilotLabel: string;
  metrics: WorldCampaignMetricsView;
  grade: WorldCampaignGradeView;
  sequence: WorldCampaignSequenceStepView[];
  recentRuns: WorldCampaignRunView[];
  topContacts: WorldCampaignContactPreview[];
  sequenceQueue: WorldCampaignSequenceContactView[];
  replyInbox: WorldCampaignInboxItemView[];
  activityFeed: WorldCampaignActivityEventView[];
  autopilot: WorldCampaignAutopilotView;
  schedule: WorldCampaignScheduleView;
  assetUrls: string[];
  createdAt: string;
  updatedAt: string;
  latestRunAt: string | null;
  launchedAt: string | null;
  completedAt: string | null;
};

export type WorldAutopilotApprovalKind =
  | "start-first-win"
  | "run-autopilot"
  | "schedule-autopilot"
  | "handle-reply"
  | "send-draft"
  | "sync-contact"
  | "copy-payment"
  | "expand-winner"
  | "upgrade"
  | "review";

export type WorldAutopilotApprovalRisk = "safe" | "approval" | "commercial";

export type WorldAutopilotApprovalItemView = {
  id: string;
  href: string | null;
  kind: WorldAutopilotApprovalKind;
  risk: WorldAutopilotApprovalRisk;
  campaignId: string | null;
  contactId: string | null;
  title: string;
  detail: string;
  value: string;
  badge: string;
  primaryLabel: string;
  secondaryLabel: string | null;
  recommendedPrompt: string | null;
  priority: number;
  createdAt: string;
  dueAt: string | null;
};

export type WorldAutopilotBriefView = {
  id: string;
  generatedAt: string;
  href: string | null;
  headline: string;
  summary: string;
  nextAction: string;
  returnHook: string;
  valueLine: string;
  totals: {
    campaigns: number;
    contacts: number;
    reachable: number;
    draftsReady: number;
    sent: number;
    replies: number;
    hotLeads: number;
    dueFollowUps: number;
    paymentReady: number;
    revenueCents: number;
  };
  cadence: {
    scheduledCampaigns: number;
    dueCampaigns: number;
    nextRunAt: string | null;
    summary: string;
  };
  proof: {
    approvalsReady: number;
    topApprovalId: string | null;
    proofLine: string;
  };
  approvals: WorldAutopilotApprovalItemView[];
};

export type WorldRevenueAttributionMetricTone = "actual" | "pipeline" | "repeat" | "efficiency";

export type WorldRevenueAttributionMetricView = {
  id: string;
  label: string;
  value: string;
  detail: string;
  tone: WorldRevenueAttributionMetricTone;
};

export type WorldRevenueAttributionCampaignView = {
  id: string;
  title: string;
  summary: string;
  actualRevenueCents: number;
  estimatedPipelineCents: number;
  projectedValueCents: number;
  contacts: number;
  replies: number;
  hotLeads: number;
  booked: number;
  won: number;
  score: number;
  topSignal: string;
  nextAction: string;
  roiProofLine: string;
};

export type WorldRevenueExpansionActionView = {
  id: string;
  campaignId: string;
  campaignTitle: string;
  contactId: string | null;
  title: string;
  detail: string;
  badge: string;
  primaryLabel: string;
  recommendedPrompt: string;
  estimatedUpsideCents: number;
  priority: number;
};

export type WorldRevenueAttributionView = {
  id: string;
  generatedAt: string;
  headline: string;
  summary: string;
  sourceLine: string;
  totalActualRevenueCents: number;
  totalEstimatedPipelineCents: number;
  totalProjectedValueCents: number;
  totalTimeSavedMinutes: number;
  conversionRate: number;
  metrics: WorldRevenueAttributionMetricView[];
  topCampaigns: WorldRevenueAttributionCampaignView[];
  expansionActions: WorldRevenueExpansionActionView[];
};

export type WorldSalesBrainScoreStatus = "strong" | "improve" | "missing";

export type WorldSalesBrainScoreView = {
  id: string;
  label: string;
  value: string;
  detail: string;
  status: WorldSalesBrainScoreStatus;
};

export type WorldSalesBrainPatternView = {
  id: string;
  campaignId: string;
  campaignTitle: string;
  title: string;
  summary: string;
  audience: string;
  offerAngle: string;
  channel: string;
  winningSignal: string;
  proofLine: string;
  actualRevenueCents: number;
  estimatedPipelineCents: number;
  score: number;
  clonePrompt: string;
  nextAction: string;
  risks: string[];
};

export type WorldSalesBrainReplyIntent = "pricing" | "booking" | "payment" | "objection" | "interested" | "unsubscribe" | "unknown";

export type WorldSalesBrainReplyActionView = {
  id: string;
  campaignId: string;
  contactId: string;
  fullName: string;
  company: string;
  intent: WorldSalesBrainReplyIntent;
  nextCommercialAction: "quote" | "deposit" | "booking" | "answer-objection" | "qualify" | "suppress" | "review";
  title: string;
  detail: string;
  badge: string;
  recommendedPrompt: string;
  priority: number;
};

export type WorldSalesBrainActionView = {
  id: string;
  campaignId: string | null;
  title: string;
  detail: string;
  badge: string;
  primaryLabel: string;
  recommendedPrompt: string;
  priority: number;
  risk: WorldAutopilotApprovalRisk;
};

export type WorldSalesBrainView = {
  id: string;
  generatedAt: string;
  headline: string;
  summary: string;
  readinessScore: number;
  readinessLabel: string;
  truthLine: string;
  offerScore: number;
  targetingScore: number;
  closeScore: number;
  repeatScore: number;
  scores: WorldSalesBrainScoreView[];
  patterns: WorldSalesBrainPatternView[];
  replyActions: WorldSalesBrainReplyActionView[];
  actions: WorldSalesBrainActionView[];
};

export type WorldAgentActionLinkKind =
  | "profile"
  | "world"
  | "pay"
  | "schedule"
  | "venture"
  | "intake"
  | "routing"
  | "handoff"
  | "quote"
  | "deposit"
  | "proof"
  | "renew";

export type WorldAgentActionLink = {
  kind: WorldAgentActionLinkKind;
  label: string;
  href: string;
};

export type WorldPublicReceizCardView = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  mediaKind: "image" | "video" | "audio" | "pdf" | "epub" | "file" | "moment";
  href: string;
  previewImageUrl: string | null;
  createdAt: string;
};

export type WorldAgentEmbodimentMode = "text" | "voice" | "avatar-live";

export type WorldAgentRenderMode = "portrait" | "live-video";

export type WorldAgentVoiceMode = "muted" | "browser" | "generated";

export type WorldAgentFallbackVoiceStyle = "neutral" | "feminine" | "masculine";

export type WorldAgentPresentationView = {
  embodimentMode: WorldAgentEmbodimentMode;
  renderMode: WorldAgentRenderMode;
  voiceMode: WorldAgentVoiceMode;
  autoplayReplies: boolean;
  captions: boolean;
  preferredVoiceName: string | null;
  fallbackVoiceStyle: WorldAgentFallbackVoiceStyle;
  voiceProfileConfigured: boolean;
  visualStyle: AvatarVisualStyle | null;
  stageLabel: string;
};

export type WorldSyntheticProviderView = {
  kind: "tts" | "render";
  adapterId: string;
  vendor: string;
  model: string | null;
  source: "worker" | "fallback";
};

export type WorldSyntheticVisemeCueView = {
  viseme: string;
  startMs: number;
  endMs: number;
  weight: number;
};

export type WorldSyntheticMotionCueView = {
  motion: string;
  startMs: number;
  endMs: number;
  intensity: number;
};

export type WorldSyntheticAudioLevelCueView = {
  startMs: number;
  endMs: number;
  level: number;
};

export type WorldSyntheticCaptionCueView = {
  text: string;
  startMs: number;
  endMs: number;
  charStart: number;
  charEnd: number;
};

export type WorldSyntheticExpressionCueView = {
  expression: "neutral" | "warm" | "thoughtful" | "smile" | "serious" | "emphasis";
  startMs: number;
  endMs: number;
  intensity: number;
};

export type WorldSyntheticAudioAssetView = {
  source: "browser" | "inline" | "worker-url";
  mimeType: string | null;
  url: string | null;
  dataUrl: string | null;
  durationMs: number;
};

export type WorldTwinRenderQualitySignalView = {
  overall: number;
  identityLock: number;
  lipSync: number;
  eyeStability: number;
  blinkNaturalness: number;
  headStability: number;
  microExpression: number;
  skinFidelity: number;
  teethAndMouth: number;
};

export type WorldTwinRenderQualityThresholdView = {
  overall: number;
  identityLock: number;
  lipSync: number;
  eyeStability: number;
  blinkNaturalness: number;
  headStability: number;
  microExpression: number;
  skinFidelity: number;
  teethAndMouth: number;
};

export type WorldTwinRenderMasterVariantRole = "master" | "preview" | "mobile" | "poster";
export type WorldTwinRenderLaneKind = "speed" | "truth";
export type WorldTwinRenderLaneStrategy = "low-latency-talking-head" | "high-fidelity-master";

export type WorldTwinRenderCameraFraming = "tight-portrait" | "medium-portrait" | "half-body";

export type WorldTwinRenderBodyPresence = "head-only" | "upper-body";

export type WorldTwinRenderEmbodimentView = {
  source: "stream" | "mastering" | "compact-shell";
  bodyPresence: WorldTwinRenderBodyPresence;
  cameraFraming: WorldTwinRenderCameraFraming;
  motionProfileId: string | null;
  stabilizationMode: "portrait-locked" | "stage-stable" | null;
  publicLiveReady: boolean;
};

export type WorldTwinRenderMasterVariantView = {
  role: WorldTwinRenderMasterVariantRole;
  lane?: WorldTwinRenderLaneKind | null;
  url: string;
  mimeType: string | null;
  widthPx: number;
  heightPx: number;
  fps: number | null;
  bitrateKbps: number | null;
};

export type WorldTwinRenderLaneView = {
  kind: WorldTwinRenderLaneKind;
  strategy: WorldTwinRenderLaneStrategy;
  engine: string | null;
  widthPx: number;
  heightPx: number;
  fps: number | null;
  latencyMs: number | null;
  cacheKey: string | null;
  bodyPresence?: WorldTwinRenderBodyPresence | null;
  cameraFraming?: WorldTwinRenderCameraFraming | null;
  motionProfileId?: string | null;
  performanceSchemaId?: string | null;
};

export type WorldOwnedTwinLatentFaceView = {
  latentId: string;
  fingerprint: string;
  engine: string | null;
  cacheKey: string;
  warm: boolean;
  sourceStorageRef: string | null;
  sourceSha256: string | null;
  identityAssetCount: number;
};

export type WorldOwnedTwinGeometryCaptureMode =
  | "single-view"
  | "multi-view"
  | "short-video"
  | "hybrid";

export type WorldOwnedTwinGeometryPoseCoverage =
  | "single"
  | "multi-angle"
  | "video-assisted"
  | "hybrid";

export type WorldOwnedTwinGeometryDepthSupervision =
  | "basic"
  | "multi-view"
  | "video-assisted"
  | "hybrid";

export type WorldOwnedTwinGeometryStructuralTier =
  | "portrait"
  | "geometry-locked"
  | "4k-structure";

export type WorldOwnedTwinLatentGeometryView = {
  latentId: string;
  fingerprint: string;
  engine: string | null;
  cacheKey: string;
  warm: boolean;
  captureMode: WorldOwnedTwinGeometryCaptureMode;
  poseCoverage: WorldOwnedTwinGeometryPoseCoverage;
  depthSupervision: WorldOwnedTwinGeometryDepthSupervision;
  structuralFidelityTier: WorldOwnedTwinGeometryStructuralTier;
  referenceStillCount: number;
  referenceClipCount: number;
  headPoseYawRange: number;
  headPosePitchRange: number;
};

export type WorldOwnedTwinVolumetricCaptureSource =
  | "multi-view"
  | "short-video"
  | "hybrid";

export type WorldOwnedTwinLatentVolumetricView = {
  latentId: string;
  fingerprint: string;
  engine: string | null;
  cacheKey: string;
  warm: boolean;
  profile: "canonical-face-volume-v1";
  captureSource: WorldOwnedTwinVolumetricCaptureSource;
  canonicalFrameCount: number;
  truthDistillProfile: "truth-grade-volumetric-distill-v1";
  lightingFingerprint: string | null;
};

export type WorldOwnedTwinLatentVoiceView = {
  latentId: string;
  fingerprint: string;
  engine: string | null;
  cacheKey: string;
  warm: boolean;
  sampleStorageRef: string | null;
  sampleSha256: string | null;
  calibrationAssetCount: number;
  referenceTranscriptHash: string | null;
};

export type WorldOwnedTwinLatentMotionView = {
  latentId: string;
  fingerprint: string;
  engine: string | null;
  cacheKey: string;
  warm: boolean;
  motionProfileId: string | null;
};

export type WorldOwnedTwinLaneLatentView = {
  kind: WorldTwinRenderLaneKind;
  strategy: WorldTwinRenderLaneStrategy;
  latentId: string;
  fingerprint: string;
  engine: string | null;
  cacheKey: string;
  warm: boolean;
};

export type WorldOwnedTwinLatentBundleView = {
  version: 1;
  ownerUserId: string;
  engineFamily: string;
  avatarEngine: string | null;
  voiceEngine: string | null;
  renderEngine: string | null;
  identityFingerprint: string | null;
  voiceFingerprint: string | null;
  motionFingerprint: string | null;
  conditioningSeed: string;
  face: WorldOwnedTwinLatentFaceView | null;
  geometry?: WorldOwnedTwinLatentGeometryView | null;
  volumetric?: WorldOwnedTwinLatentVolumetricView | null;
  voice: WorldOwnedTwinLatentVoiceView | null;
  motion: WorldOwnedTwinLatentMotionView | null;
  render: {
    speed: WorldOwnedTwinLaneLatentView;
    truth: WorldOwnedTwinLaneLatentView;
  };
  createdAt: string;
  updatedAt: string;
};

export type WorldTwinRenderMasteringView = {
  targetTier: WorldTwinRealismTargetTier;
  masterWidthPx: number;
  masterHeightPx: number;
  previewWidthPx: number;
  previewHeightPx: number;
  fps: number;
  lanes?: WorldTwinRenderLaneView[] | null;
  variants: WorldTwinRenderMasterVariantView[];
};

export type WorldTwinRenderQualityGateStatus = "accepted" | "rerendered" | "rejected" | "fallback";

export type WorldTwinRenderQualityGateView = {
  targetTier: WorldTwinRealismTargetTier;
  status: WorldTwinRenderQualityGateStatus;
  attempts: number;
  acceptedAttempt: number | null;
  rejectedAttempts: number;
  thresholdFailures: string[];
  thresholds: WorldTwinRenderQualityThresholdView;
  embodiment?: WorldTwinRenderEmbodimentView | null;
};

export type WorldTwinReferenceVerificationStatus = "verified" | "rejected" | "quarantined" | "missing";

export type WorldTwinReferenceVerificationThresholdView = {
  identitySimilarity: number;
  mouthDrift: number;
  eyeDrift: number;
  overallDrift: number;
};

export type WorldTwinReferenceVerificationView = {
  status: WorldTwinReferenceVerificationStatus;
  source: "backend" | "derived";
  verifiedAt: string | null;
  identitySimilarity: number | null;
  mouthDrift: number | null;
  eyeDrift: number | null;
  overallDrift: number | null;
  thresholdFailures: string[];
  thresholds: WorldTwinReferenceVerificationThresholdView;
};

export type WorldTwinPromotionStatus = "pending" | "approved" | "quarantined";

export type WorldTwinPromotionView = {
  status: WorldTwinPromotionStatus;
  avatarId: string;
  targetTier: WorldTwinRealismTargetTier | null;
  approvedAt: string | null;
  approvedBy: string | null;
  approvalReference: string | null;
  sourceReplyId: string | null;
  renderModel: string | null;
  evidenceCount: number;
  reason: string;
  quarantinedAt?: string | null;
  historyCount?: number;
  referenceVerification?: WorldTwinReferenceVerificationView | null;
};

export type WorldTwinPromotionSnapshotView = WorldTwinPromotionView & {
  qualitySignals?: WorldTwinRenderQualitySignalView | null;
  qualityGate?: WorldTwinRenderQualityGateView | null;
  mastering?: WorldTwinRenderMasteringView | null;
};

export type WorldTwinSourceIdentityKind = "avatar-source" | "profile-avatar" | "avatar-render";

export type WorldTwinSourceIdentityContinuity = "canonical" | "fallback";

export type WorldTwinSourceIdentityView = {
  continuity: WorldTwinSourceIdentityContinuity;
  kind: WorldTwinSourceIdentityKind;
  imageUrl: string | null;
  avatarId: string | null;
  avatarRevision: number | null;
  visualStyle: AvatarVisualStyle | null;
  generationProvider: string | null;
  generationModel: string | null;
  updatedAt: string | null;
};

export type WorldTwinFaceFeatureBoundsView = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type WorldTwinFaceFeatureAnchorView = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type WorldTwinFaceFeatureFrameBoxView = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type WorldTwinFaceFeatureMapView = {
  confidence: number;
  faceBox: WorldTwinFaceFeatureBoundsView;
  leftEye: WorldTwinFaceFeatureAnchorView;
  rightEye: WorldTwinFaceFeatureAnchorView;
  mouth: WorldTwinFaceFeatureAnchorView;
};

export type WorldTwinFaceFeatureAuthorityView = "backend" | "apple-vision" | "server-heuristic" | "browser-native";

export type WorldTwinFaceFeatureFrameMapView = {
  confidence: number;
  faceBox: WorldTwinFaceFeatureBoundsView;
  leftEye: WorldTwinFaceFeatureFrameBoxView;
  rightEye: WorldTwinFaceFeatureFrameBoxView;
  mouth: WorldTwinFaceFeatureFrameBoxView;
};

export type WorldTwinPublicAcceptanceGateView = {
  scope: "approved-public-twin";
  status: "accepted" | "blocked";
  failures: string[];
  checkedAt: string;
};

export type WorldTwinCompactShellAssetView = {
  target: "compact-live-bust";
  profileId: string;
  liveVideoUrl: string | null;
  idleVideoUrl: string | null;
  posterImageUrl: string | null;
  backgroundImageUrl: string | null;
  depthImageUrl: string | null;
  shadowImageUrl: string | null;
  lightingImageUrl: string | null;
  liveShadowImageUrl: string | null;
  liveLightingImageUrl: string | null;
  mimeType: string | null;
  widthPx: number | null;
  heightPx: number | null;
  liveFps: number | null;
  idleFps: number | null;
  relightable: boolean;
  bodyPresence: "upper-body";
  motionMode: "dedicated-compact-live";
  renderProfile: "continuous-compact-volumetric";
  lightingMode: "reactive-compact-scene";
  motionProfileId: string;
  warmStrategy: "compact-shell-live-first";
  playbackMode: "continuous-live-shell";
  refreshCadenceMs: number;
  sceneSupervisionProfile: "compact-truth-speed-scene-v1";
  bodyPerformanceProfile: "upper-body-live-v2";
  breathProfileId: "compact-breath-sync-v1";
  featureMap?: WorldTwinFaceFeatureMapView | null;
};

export type WorldTwinLiveSessionProvider = "livekit";

export type WorldTwinLiveSessionParticipantRole = "viewer" | "publisher";

export type WorldTwinLiveSessionCapabilityView = {
  pipeline: "clip-ingress" | "native-session";
  rendererClass: string;
  nativeRealtime: boolean;
  native3d: boolean;
  sessionId: string | null;
  supportsAudioChunkStreaming: boolean;
  supportsContinuousFramePublishing: boolean;
  acceptedAudioChunkMimeTypes: string[];
  maxChunkDurationMs: number | null;
};

export type WorldTwinLiveSessionView = {
  provider: WorldTwinLiveSessionProvider;
  transport: "sfu";
  url: string;
  token: string;
  roomName: string;
  identity: string;
  username: string;
  replySessionId: string;
  participantRole: WorldTwinLiveSessionParticipantRole;
  expiresAt: string;
  capabilities?: WorldTwinLiveSessionCapabilityView | null;
};

export type WorldSyntheticVideoAssetView = {
  source: "canvas" | "worker-stream" | "live-session";
  streamUrl: string | null;
  posterImageUrl: string | null;
  containsAudio: boolean;
  embodiment?: WorldTwinRenderEmbodimentView | null;
  liveSession?: WorldTwinLiveSessionView | null;
  compactShell?: WorldTwinCompactShellAssetView | null;
  featureMap?: WorldTwinFaceFeatureMapView | null;
  qualitySignals?: WorldTwinRenderQualitySignalView | null;
  qualityGate?: WorldTwinRenderQualityGateView | null;
  mastering?: WorldTwinRenderMasteringView | null;
  referenceVerification?: WorldTwinReferenceVerificationView | null;
};

export type WorldSyntheticStreamView = {
  durationMs: number;
  visemes: WorldSyntheticVisemeCueView[];
  motions: WorldSyntheticMotionCueView[];
  audioLevels: WorldSyntheticAudioLevelCueView[];
  captions: WorldSyntheticCaptionCueView[];
  expressions: WorldSyntheticExpressionCueView[];
  transport: "simulated" | "self-hosted";
};

export type WorldSyntheticReplyProvenanceView = {
  replyId: string;
  algorithm: "hmac-sha256";
  keyId: string;
  signature: string;
  payloadHash: string;
  signedAt: string;
  disclosure: "synthetic-avatar";
  providerSummary: string;
  verificationHint: string;
  sourceIdentity?: WorldTwinSourceIdentityView | null;
  approvalLineage?: WorldTwinPromotionView | null;
  cognitionFrameId?: string | null;
  responseProposalId?: string | null;
  groundingCitations?: WorldTwinResponseProposal["groundingCitations"];
  voiceConsentDigest?: string | null;
  generatedWordsAreBiologicalSpeech?: false;
};

export type WorldTwinRealismTargetTier = "baseline" | "production" | "cinema";

export type WorldTwinRealismGapPriority = "critical" | "high" | "medium";

export type WorldTwinRealismGapView = {
  id: string;
  priority: WorldTwinRealismGapPriority;
  label: string;
  detail: string;
};

export type WorldTwinRealismAssessmentView = {
  targetTier: WorldTwinRealismTargetTier;
  overallScore: number;
  gradeLabel: string;
  stillScore: number;
  motionScore: number;
  voiceScore: number;
  consistencyScore: number;
  summary: string;
  strengths: string[];
  gaps: WorldTwinRealismGapView[];
  nextMilestones: string[];
  measuredAt: string;
};

export type WorldAgentPerformanceView = WorldAgentPresentationView & {
  transcript: string;
  audioText: string;
  speaking: boolean;
  disclosureLabel?: string;
  ttsProvider?: WorldSyntheticProviderView | null;
  renderProvider?: WorldSyntheticProviderView | null;
  audioAsset?: WorldSyntheticAudioAssetView | null;
  videoAsset?: WorldSyntheticVideoAssetView | null;
  stream?: WorldSyntheticStreamView | null;
  provenance?: WorldSyntheticReplyProvenanceView | null;
  sourceIdentity?: WorldTwinSourceIdentityView | null;
  realism?: WorldTwinRealismAssessmentView | null;
  approvalGate?: WorldTwinPublicAcceptanceGateView | null;
  twinApproval?: WorldTwinPromotionView | null;
};

export type WorldAvailabilitySlotView = {
  id: string;
  startAt: string;
  endAt: string;
};

export type WorldPublicBookingQuestionView = {
  id: string;
  label: string;
  required: boolean;
};

export type WorldPublicBookingView = {
  slotMinutes: number;
  customQuestions: WorldPublicBookingQuestionView[];
  slots: WorldAvailabilitySlotView[];
  lastCheckedAt: string;
};

export type WorldAgentBookingConfirmationView = {
  eventId: string;
  title: string;
  startAt: string;
  endAt: string;
  attendeeName: string;
  attendeeEmail: string;
  timezone: string | null;
  location: string;
};

export type WorldAgentMemoryEntryView = {
  id: string;
  /** Accepted server correlation for legacy non-UUID transport IDs only. */
  persistedId?: string;
  /** Retained accepted transport alias when the canonical ID was held first. */
  transportId?: string;
  role: "user" | "assistant";
  body: string;
  createdAt: string;
  scope: Exclude<AgentMemoryScope, "none">;
  channel: "profile" | "world" | "chat";
};

export type WorldPublicAgentView = {
  guide?: string;
  acceptsQuestions?: boolean;
  deviceFirst?: boolean;
  displayName: string;
  memoryScope: AgentMemoryScope;
  capabilities: AgentCapability[];
  updatedAt: string;
};

export type WorldPublicBusinessScopeView = {
  intakeEnabled: boolean;
  routingEnabled: boolean;
  teamHandoffEnabled: boolean;
  quoteEnabled: boolean;
  depositEnabled: boolean;
  proofEnabled: boolean;
  renewalEnabled: boolean;
};

export type WorldTwinAvailabilityState = "public-ready" | "setup-required";

export type WorldTwinAvailabilityReason =
  | "ready"
  | "missing-avatar"
  | "missing-settings"
  | "missing-avatar-and-settings";

export type WorldTwinAvailabilityView = {
  state: WorldTwinAvailabilityState;
  reason: WorldTwinAvailabilityReason;
  visibleToPublic: boolean;
  canOpenConversation: boolean;
  ownerActionPath: string;
};

export type WorldPublicTwinPreviewView = {
  username: string;
  displayName: string;
  profileAvatarUrl: string | null;
  avatarImageUrl: string | null;
  avatarUpdatedAt?: string | null;
  featureMap?: WorldTwinFaceFeatureMapView | null;
  featureMapAuthority?: WorldTwinFaceFeatureAuthorityView | null;
  featureMapSourceWidth?: number | null;
  featureMapSourceHeight?: number | null;
  sourceImageUrl: string | null;
  visualStyle: AvatarVisualStyle | null;
  agentDisplayName: string | null;
  sigilKaiPulse?: string | null;
  canonicalSourceLocked: boolean;
  twinAvailability?: WorldTwinAvailabilityView | null;
};

export type WorldPublicProfileView = {
  username: string;
  displayName: string;
  bio: string | null;
  createdAt: string;
  identityKaiPulse?: string | null;
  profileAvatarUrl: string | null;
  bannerUrl: string | null;
  profilePath: string;
  worldPath: string;
  payPath: string | null;
  schedulePath: string | null;
  stats: {
    followers: number;
    following: number;
    originals: number;
  };
  avatar: WorldPublicAvatarView | null;
  agent: WorldPublicAgentView | null;
  presence: WorldPublicPresenceView | null;
  ventures: WorldPublicVentureView[];
  receipts: WorldPublicReceiptView[];
  featuredDistrict: WorldPublicDistrictView | null;
  booking: WorldPublicBookingView | null;
  showcaseReceiz: WorldPublicReceizCardView[];
  memories: WorldAgentMemoryEntryView[];
  sourceIdentity?: WorldTwinSourceIdentityView | null;
  businessScope?: WorldPublicBusinessScopeView | null;
  presentation?: WorldAgentPresentationView | null;
  twinApproval?: WorldTwinPromotionView | null;
  twinAvailability?: WorldTwinAvailabilityView | null;
};

export type WorldAgentProfileReply = {
  operationId?: string;
  contactReceipt?: WorldConversationContactReceipt;
  bookingProposal?: WorldConversationBookingProposal;
  bookingPaymentRequest?:import("./profileConversationBooking").WorldConversationBookingPaymentRequest;
  message: string;
  source: "upstream" | "fallback" | "local";
  memoryScope: AgentMemoryScope;
  actions: WorldAgentActionLink[];
  receizCards: WorldPublicReceizCardView[];
  memory: WorldAgentMemoryEntryView[];
  bookingSlots: WorldAvailabilitySlotView[];
  bookingConfirmation: WorldAgentBookingConfirmationView | null;
  performance?: WorldAgentPerformanceView | null;
  cognition?: {
    frame: WorldTwinCognitionFrame;
    proposal: WorldTwinResponseProposal;
  };
  proof?: {
    sourcePrimitive: "receiz.subject.proof_brain.v1";
    subjectId: string;
    subjectHead: string;
    showcaseHead: string;
    objectCount: string;
    indexRoot: string;
    retrievalReceiptId: string;
    primaryObjects: Array<{
      proofObjectId: string;
      objectDigest: string;
      verifyPath: string;
      segmentDigest: string;
      matchedTerms: readonly string[];
    }>;
    registryDigest: string;
    reducerDigest: string;
    modelOutputIsAuthority: false;
  };
};
