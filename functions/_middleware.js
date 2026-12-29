// Canonical host redirect: duplicate hosts -> www.paymentstraininghub.com.
// Cloudflare Pages _redirects does NOT support domain-level sources, so this
// middleware carries the redirect. Covers .in hosts, apex .com, and the
// production pages.dev duplicate (paymentforge.pages.dev), which was
// ranking above the real domain and splitting SEO authority. Preview
// deployment subdomains get X-Robots-Tag noindex so they never enter the
// index. Path and query are preserved.
//
// Descriptive lesson aliases also live here: Cloudflare Pages honours at
// most 200 STATIC rules in _redirects and silently drops the rest (proven
// live 25 Dec 2026), so the 925 alias -> canonical lesson rules cannot
// live in _redirects. Keep _redirects well under 200 static rules.
import {
  entitlementForRequest,
  canReadLesson,
  canPlayMedia,
  canReadCareerVault,
  hasAnyCourse,
  privateHeaders,
  deniedResponse,
} from "./_entitlement.js";
import { AUDIO_SIZES } from "./_audio-sizes.js";

const DUPLICATE_HOSTS = new Set([
  "www.paymentstraininghub.in",
  "paymentstraininghub.in",
  "paymentstraininghub.com",
  "paymentforge.pages.dev",
]);
const LESSON_ALIASES = {
"/lessons/3d-secure-requestor-initiated-3ri-transactions": "/lessons/ch34s2",
"/lessons/a-basic-mt103-decrypted-mandatory-fields-only": "/lessons/ch53s1",
"/lessons/a-complete-cross-border-payment-putting-it-together": "/lessons/ch15s7",
"/lessons/a-compliance-operating-model-for-a-payments-firm-putting-gdpr-bsa-and": "/lessons/ch81s7",
"/lessons/a-day-in-payment-operations": "/lessons/ch44s1",
"/lessons/a-payment-in-plain-words": "/lessons/ch1s1",
"/lessons/a-worked-example-with-three-banks": "/lessons/ch17s5",
"/lessons/aba-routing-numbers-how-us-payments-find-the-right-bank": "/lessons/ch10s12",
"/lessons/acceptance-criteria-and-given-when-then-done-properly": "/lessons/ch103s6",
"/lessons/acceptance-criteria-for-ai-features": "/lessons/ch98s5",
"/lessons/access-controls-and-segregation-of-duties-inside-a-payments-operation": "/lessons/ch87s5",
"/lessons/accessibility-inclusive-payments-and-psd3": "/lessons/ch65s4",
"/lessons/account-structures-direct-nested-and-payable-through": "/lessons/ch13s4",
"/lessons/account-taxonomy-current-savings-nostro-vostro-suspense-settlement": "/lessons/ch70s1",
"/lessons/ach-in-depth-the-nacha-rules-sec-codes-batches-and-files-returns-and": "/lessons/ch92s3",
"/lessons/ach-the-batch-network-that-pays-america": "/lessons/ch10s4",
"/lessons/ack-and-nack-and-what-network-validation-checks": "/lessons/ch54s9",
"/lessons/acquiring-economics-pricing-a-merchant-mdr-and-the-acquirer-p-and-l": "/lessons/ch78s6",
"/lessons/acss-the-retail-batch-engine": "/lessons/ch101s3",
"/lessons/actc-the-accepted-technical-validation-status": "/lessons/ch6s12",
"/lessons/admi-messages-the-administration-layer-of-iso-20022": "/lessons/ch73s1",
"/lessons/adoption-timeline-and-cbpr-plus": "/lessons/ch6s6",
"/lessons/aeps-aadhaar-enabled-payment-system": "/lessons/ch33s8",
"/lessons/agentic-payment-protocols-part-1-mcp-a2a-and-the-agent-stack": "/lessons/ch27s11",
"/lessons/agentic-payment-protocols-part-2-ap2-tap-agent-pay-acp-ucp-and-x402": "/lessons/ch27s12",
"/lessons/ai-across-payments-reconciliation-fraud-customer-service-and-operational": "/lessons/ch27s9",
"/lessons/ai-agents-what-they-do-and-how-they-differ-from-a-chatbot": "/lessons/ch96s4",
"/lessons/ai-in-customer-service-for-payments": "/lessons/ch100s4",
"/lessons/ai-in-exception-prediction": "/lessons/ch100s2",
"/lessons/ai-in-fraud-detection": "/lessons/ch100s3",
"/lessons/ai-in-fraud-detection-and-operations": "/lessons/ch27s3",
"/lessons/ai-in-payments-operations-reconciliation-matching-exception-prediction": "/lessons/ch85s6",
"/lessons/ai-in-reconciliation-matching": "/lessons/ch100s1",
"/lessons/aml-and-counter-terrorist-financing-in-payments-monitoring-and-the": "/lessons/ch86s5",
"/lessons/aml-screening-in-detail-name-screening-transaction-screening-and-false": "/lessons/ch95s1",
"/lessons/analytics-on-payment-data-liquidity-fraud-and-customer-insight": "/lessons/ch85s4",
"/lessons/anatomy-of-a-bank-card": "/lessons/ch63s3",
"/lessons/anatomy-of-a-user-story-that-developers-can-build": "/lessons/ch103s3",
"/lessons/anatomy-of-an-iso-8583-message": "/lessons/ch104s1",
"/lessons/ansi-x12-and-the-820-payment-orders-in-the-north-american-standard": "/lessons/ch8s13",
"/lessons/api-analysis-and-interface-specifications": "/lessons/ch28s5",
"/lessons/api-business-data-rules-and-validations": "/lessons/ch29s3",
"/lessons/api-versioning-and-lifecycle-how-to-change-an-api-without-breaking-clients": "/lessons/ch80s1",
"/lessons/apis-messaging-queues-files-and-event-streaming": "/lessons/ch47s5",
"/lessons/app-fraud-and-the-uk-psr-reimbursement-rules": "/lessons/ch24s8",
"/lessons/app-scams-and-mule-accounts-how-mule-networks-are-detected-and-dismantled": "/lessons/ch95s6",
"/lessons/approval-limits-and-authorisation": "/lessons/ch99s2",
"/lessons/architecture-patterns-sync-async-events-and-idempotency": "/lessons/ch48s5",
"/lessons/atm-cash-withdrawals-the-sepa-cards-framework-clearing-and-settlement": "/lessons/ch63s7",
"/lessons/audit-trails-and-explainability": "/lessons/ch99s4",
"/lessons/audit-trails-and-record-keeping-what-must-be-provable-after-the-fact": "/lessons/ch87s6",
"/lessons/authentication-proving-who-you-are-before-the-money-moves": "/lessons/ch4s9",
"/lessons/authorisation-and-debit-committing-the-funds": "/lessons/ch4s3",
"/lessons/authorisation-end-to-end": "/lessons/ch104s7",
"/lessons/authorised-party-initiation-and-financial-institution-payment-initiation": "/lessons/ch60s6",
"/lessons/authorization-capture-clearing-settlement-in-detail": "/lessons/ch31s4",
"/lessons/authorization-in-real-time": "/lessons/ch21s2",
"/lessons/automated-vs-manual-reconciliation-and-end-of-day-processing": "/lessons/ch40s6",
"/lessons/automating-exceptions-and-investigations": "/lessons/ch41s8",
"/lessons/available-reserved-and-blocked-liquidity-position-states": "/lessons/ch19s10",
"/lessons/ba-artefacts-that-carry-a-payment-design-mapping-sheets-sequence-diagrams": "/lessons/ch28s8",
"/lessons/bacs-in-depth-direct-debit-direct-credit-and-the-three-day-cycle": "/lessons/ch91s1",
"/lessons/bacs-the-three-day-cycle-that-pays-the-nation": "/lessons/ch12s4",
"/lessons/balance-enquiry-account-validation-and-posting-the-core-banking-services": "/lessons/ch47s10",
"/lessons/bank-of-america-and-wells-fargo": "/lessons/ch37s3",
"/lessons/bank-to-bank-pacs-002-pacs-003-pacs-004-pacs-008-pacs-009-in-depth": "/lessons/ch39s3",
"/lessons/banking-as-a-service-in-practice-the-api-layer-ledgering-and-control": "/lessons/ch85s2",
"/lessons/barclays-and-northgate-bank": "/lessons/ch37s5",
"/lessons/batching-and-clearing-files": "/lessons/ch21s4",
"/lessons/bbps-how-bharat-bill-payment-works": "/lessons/ch33s3",
"/lessons/bcbs-intraday-liquidity-monitoring-tools": "/lessons/ch19s9",
"/lessons/bilateral-and-multilateral-limits-in-depth": "/lessons/ch17s11",
"/lessons/bilateral-netting-in-practice": "/lessons/ch17s3",
"/lessons/bill-payment-pre-authorized-debit-and-direct-deposit": "/lessons/ch101s6",
"/lessons/bills-of-exchange-and-promissory-notes-parties-and-the-four-corner-model": "/lessons/ch66s6",
"/lessons/bnpl-how-buy-now-pay-later-works-and-where-the-risk-sits": "/lessons/ch78s7",
"/lessons/booking-entries-per-message-how-a-payment-posts-to-the-ledger": "/lessons/ch79s2",
"/lessons/booking-entries-per-message-pacs-008-pacs-004-and-camt-056-with-the": "/lessons/ch71s4",
"/lessons/booking-versus-non-booking-entries": "/lessons/ch71s3",
"/lessons/boundary-time-out-and-duplicate-testing-for-real-time-flows": "/lessons/ch42s8",
"/lessons/brd-and-fsd-documents-for-payments": "/lessons/ch28s6",
"/lessons/breaks-suspense-accounts-unmatched-transactions-duplicates-and-date": "/lessons/ch40s5",
"/lessons/build-versus-buy-the-decision-framework-for-payment-technology": "/lessons/ch83s5",
"/lessons/building-a-fraud-prevention-culture": "/lessons/ch24s7",
"/lessons/buna-cross-border-instant-payments-for-the-arab-region": "/lessons/ch74s6",
"/lessons/business-application-header-head-001": "/lessons/ch6s10",
"/lessons/business-models-in-payments-where-the-money-comes-from": "/lessons/ch82s2",
"/lessons/business-process-modelling-as-is-and-to-be-flows": "/lessons/ch28s2",
"/lessons/business-rules-and-processing-conditions": "/lessons/ch28s3",
"/lessons/cache-stampede-ttl-jitter-and-single-flight": "/lessons/ch79s8",
"/lessons/camt-026-in-depth-unable-to-apply": "/lessons/ch73s13",
"/lessons/camt-027-claim-non-receipt-when-the-money-never-arrived": "/lessons/ch73s4",
"/lessons/camt-035-camt-058-and-camt-059-proprietary-investigations-and-the": "/lessons/ch39s12",
"/lessons/camt-036-and-camt-055-the-debit-authorisation-response-and-the-customer": "/lessons/ch73s12",
"/lessons/camt-037-claim-non-receipt-the-newer-claim-message-and-how-it-differs-from": "/lessons/ch73s11",
"/lessons/camt-050-camt-025-and-camt-054-a2a-and-u2a-modes-tips-dca-vs-tips-as": "/lessons/ch59s5",
"/lessons/camt-057-in-depth-the-notification-to-receive": "/lessons/ch39s9",
"/lessons/camt-057-notification-to-receive-knowing-the-money-is-coming": "/lessons/ch73s2",
"/lessons/camt-060-the-account-reporting-request": "/lessons/ch39s8",
"/lessons/camt-087-request-to-modify-payment-fixing-a-payment-after-it-was-sent": "/lessons/ch73s5",
"/lessons/canada-real-time-rail-and-the-pcrn": "/lessons/ch74s18",
"/lessons/capstone-a-us-bank-joins-the-rtp-network": "/lessons/ch29s9",
"/lessons/capstone-an-australian-bank-joins-the-npp": "/lessons/ch29s8",
"/lessons/capstone-brief-ba-on-a-swift-mt-to-iso-20022-migration": "/lessons/ch29s1",
"/lessons/capstone-brief-design-an-ai-assisted-payments-feature": "/lessons/ch100s7",
"/lessons/capstone-exercise-draw-the-hub": "/lessons/ch48s7",
"/lessons/capstone-exercise-trace-a-card-payment-end-to-end": "/lessons/ch29s7",
"/lessons/capstone-specify-it-end-to-end": "/lessons/ch100s8",
"/lessons/card-network-roles": "/lessons/ch31s1",
"/lessons/card-on-file-and-tokenization-for-recurring": "/lessons/ch34s6",
"/lessons/card-present-vs-card-not-present-transactions": "/lessons/ch63s2",
"/lessons/cards-how-a-card-payment-really-works": "/lessons/ch2s3",
"/lessons/case-assignment-notification-camt-030": "/lessons/ch73s14",
"/lessons/case-lifecycle-and-stop-or-recall-running-an-investigation-to-closure": "/lessons/ch73s6",
"/lessons/case-status-reporting-camt-038-and-camt-039": "/lessons/ch73s15",
"/lessons/case-study-1-canada-real-time-rail-launch": "/lessons/ch102s1",
"/lessons/case-study-10-same-day-ach-expansion": "/lessons/ch102s10",
"/lessons/case-study-11-canada-retail-payment-activities-act-readiness": "/lessons/ch102s11",
"/lessons/case-study-12-cross-border-north-america-payments-corridor": "/lessons/ch102s12",
"/lessons/case-study-2-interac-e-transfer-migration-and-autodeposit": "/lessons/ch102s2",
"/lessons/case-study-3-lynx-high-value-settlement-renewal": "/lessons/ch102s3",
"/lessons/case-study-4-acss-retail-batch-modernization": "/lessons/ch102s4",
"/lessons/case-study-5-fednow-instant-payments-launch": "/lessons/ch102s5",
"/lessons/case-study-6-fedwire-iso-20022-migration": "/lessons/ch102s6",
"/lessons/case-study-7-rtp-network-and-request-for-payment": "/lessons/ch102s7",
"/lessons/case-study-8-zelle-person-to-person-growth-and-fraud-controls": "/lessons/ch102s8",
"/lessons/case-study-9-chips-and-private-high-value-clearing": "/lessons/ch102s9",
"/lessons/cash-concentration-and-the-in-house-bank": "/lessons/ch76s9",
"/lessons/cash-forecasting-predicting-the-money-before-it-moves": "/lessons/ch76s6",
"/lessons/cash-management-camt-029-camt-052-camt-053-camt-054-camt-056-in-depth": "/lessons/ch39s4",
"/lessons/cash-management-services-what-a-bank-offers-a-corporate-treasurer": "/lessons/ch76s1",
"/lessons/cash-management-versus-bank-liquidity-management-two-different-jobs": "/lessons/ch76s7",
"/lessons/cbpr-after-migration-what-comes-next-for-cross-border-payments": "/lessons/ch55s2",
"/lessons/cbpr-and-the-mt-to-mx-migration-coexistence-translation-and-truncated": "/lessons/ch94s3",
"/lessons/cbpr-plus-usage-guidelines-and-scheme-rules": "/lessons/ch8s6",
"/lessons/ccil-the-clearing-corporation-of-india": "/lessons/ch33s12",
"/lessons/central-bank-accounts-how-settlement-actually-happens": "/lessons/ch77s5",
"/lessons/central-bank-digital-currencies": "/lessons/ch27s1",
"/lessons/central-bank-facilities-and-collateral": "/lessons/ch19s6",
"/lessons/central-bank-money-versus-commercial-bank-money": "/lessons/ch69s3",
"/lessons/cgi-mp-common-usage-guidelines-for-corporates-and-banks": "/lessons/ch8s10",
"/lessons/channels-and-the-gateway": "/lessons/ch25s2",
"/lessons/chaps-high-value-payments-with-same-day-finality": "/lessons/ch12s3",
"/lessons/chaps-in-depth-high-value-same-day-payments-and-the-rtgs": "/lessons/ch91s2",
"/lessons/chargebacks-in-depth": "/lessons/ch31s7",
"/lessons/chats-hong-kong-s-rtgs-system": "/lessons/ch13s10",
"/lessons/cheque-clearing-physical-image-based-truncation-and-timelines": "/lessons/ch64s4",
"/lessons/cheque-conversion-turning-a-paper-cheque-into-an-electronic-payment": "/lessons/ch64s8",
"/lessons/cheques-still-relevant-in-some-markets": "/lessons/ch2s4",
"/lessons/chips-in-depth-private-sector-large-value-clearing-netting-and-final": "/lessons/ch92s2",
"/lessons/chips-private-sector-netting-for-large-payments": "/lessons/ch10s5",
"/lessons/choosing-a-model-for-a-payment-system": "/lessons/ch18s6",
"/lessons/choosing-between-fedwire-fednow-ach-and-chips": "/lessons/ch10s7",
"/lessons/choosing-the-right-rail-a-worked-example": "/lessons/ch9s8",
"/lessons/choosing-the-right-system-a-worked-example": "/lessons/ch12s7",
"/lessons/cips-china-s-cross-border-payment-system": "/lessons/ch13s9",
"/lessons/claim-non-receipt-in-depth-camt-027-from-claim-to-resolution": "/lessons/ch73s17",
"/lessons/clearing-and-settlement-messages": "/lessons/ch104s8",
"/lessons/clearing-houses-and-central-banks": "/lessons/ch3s4",
"/lessons/clearing-houses-and-central-counterparties": "/lessons/ch17s6",
"/lessons/clearing-routing-and-message-exchange": "/lessons/ch4s4",
"/lessons/cloud-and-deployment-architecture-for-payment-platforms": "/lessons/ch48s8",
"/lessons/cls-and-foreign-exchange-settlement": "/lessons/ch20s6",
"/lessons/cls-in-detail-timetable-and-member-structure": "/lessons/ch20s9",
"/lessons/clsnow-same-day-fx-settlement": "/lessons/ch20s8",
"/lessons/collections-pain-008-and-pacs-003-step-by-step": "/lessons/ch62s4",
"/lessons/common-errors-and-validation-in-pacs-008": "/lessons/ch7s7",
"/lessons/common-fraud-patterns-in-payments": "/lessons/ch24s5",
"/lessons/comparing-instant-schemes-through-four-design-choices": "/lessons/ch46s8",
"/lessons/comparing-the-three-models": "/lessons/ch18s5",
"/lessons/compliance-sanctions-and-de-risking": "/lessons/ch13s7",
"/lessons/components-1-to-6-from-channel-to-screening": "/lessons/ch48s2",
"/lessons/components-13-to-18-from-settlement-to-audit": "/lessons/ch48s4",
"/lessons/components-7-to-12-from-fraud-checks-to-clearing": "/lessons/ch48s3",
"/lessons/confirmation-of-payee-and-the-fight-against-fraud": "/lessons/ch12s6",
"/lessons/confirmation-of-payee-how-name-checking-works-and-what-a-no-match-means": "/lessons/ch91s4",
"/lessons/control-ownership-naming-the-owner": "/lessons/ch99s3",
"/lessons/controls-operations-in-detail-preventive-vs-detective-maker-checker": "/lessons/ch95s8",
"/lessons/core-banking-integration-patterns": "/lessons/ch47s2",
"/lessons/core-banking-products-surveyed-t24-finacle-flexcube-and-bancs": "/lessons/ch90s9",
"/lessons/core-data-elements-de2-to-de49": "/lessons/ch104s3",
"/lessons/correspondent-banking-in-depth-how-the-network-really-works": "/lessons/ch94s1",
"/lessons/credit-transfer-transaction-the-single-payment": "/lessons/ch7s4",
"/lessons/credit-transfers-the-default-business-payment": "/lessons/ch2s1",
"/lessons/crediting-the-beneficiary-and-notification": "/lessons/ch4s6",
"/lessons/cross-border-data-transfers-when-a-payment-message-leaves-the-region": "/lessons/ch81s3",
"/lessons/cross-border-innovation-mbridge-and-project-nexus": "/lessons/ch27s4",
"/lessons/cross-border-instant-linking-project-nexus-the-g20-targets-and-bilateral": "/lessons/ch74s15",
"/lessons/cross-border-instant-payments-linking-domestic-instant-systems": "/lessons/ch94s7",
"/lessons/cross-border-payments-from-india-swift-nostro-vostro-and-a-worked-example": "/lessons/ch33s7",
"/lessons/cryptocurrencies-reshaping-payments": "/lessons/ch55s4",
"/lessons/csm-interoperability-and-routing-when-debtor-and-creditor-banks-use": "/lessons/ch88s6",
"/lessons/currency-and-amount-decimal-precision-and-minor-units": "/lessons/ch67s2",
"/lessons/customer-accounts-internal-accounts-nostro-and-vostro-ledgers": "/lessons/ch90s2",
"/lessons/customer-authentication-mfa-sca-and-step-up": "/lessons/ch26s5",
"/lessons/customer-authentication-passwords-mfa-and-strong-customer-authentication": "/lessons/ch43s2",
"/lessons/customer-journeys-in-payments-the-moments-that-decide-trust": "/lessons/ch82s4",
"/lessons/customer-reporting-and-the-sepa-2024-transition-to-2019-messages": "/lessons/ch61s6",
"/lessons/customer-to-bank-pain-001-pain-002-pain-008-in-depth": "/lessons/ch39s2",
"/lessons/customer-to-bank-space-pain-001-pain-002-and-the-exchange-periods": "/lessons/ch61s3",
"/lessons/cut-off-management-and-processing-calendars": "/lessons/ch44s2",
"/lessons/data-enrichment-normalisation-and-reference-data": "/lessons/ch38s4",
"/lessons/data-lineage-retention-and-auditability": "/lessons/ch38s6",
"/lessons/data-mapping-and-message-mapping-field-by-field-mt-to-mx": "/lessons/ch84s5",
"/lessons/data-requirements-for-an-ai-feature": "/lessons/ch98s3",
"/lessons/data-subject-rights-in-payments-access-erasure-and-the-aml-wall": "/lessons/ch81s2",
"/lessons/database-design-for-payments": "/lessons/ch36s7",
"/lessons/debit-authorisation-request-and-response-camt-037-and-camt-036": "/lessons/ch73s16",
"/lessons/debtor-agent-and-creditor-agent-the-banks-that-act": "/lessons/ch3s2",
"/lessons/debtor-and-creditor-the-two-ends-of-every-payment": "/lessons/ch3s1",
"/lessons/decomposing-an-epic-without-losing-the-outcome": "/lessons/ch103s2",
"/lessons/defect-management-entry-and-exit-criteria": "/lessons/ch42s6",
"/lessons/defect-management-severity-triage-and-the-defect-lifecycle": "/lessons/ch84s7",
"/lessons/deferred-net-settlement": "/lessons/ch18s3",
"/lessons/defining-success-metrics-and-handling-ai-failures": "/lessons/ch100s6",
"/lessons/defining-the-problem-and-the-ai-use-case": "/lessons/ch98s2",
"/lessons/definition-of-ready-and-done-common-mistakes-and-capstone": "/lessons/ch103s12",
"/lessons/design-patterns-and-what-good-looks-like": "/lessons/ch25s7",
"/lessons/designing-a-settlement-system-a-ba-checklist-from-requirements-to-go-live": "/lessons/ch77s8",
"/lessons/designing-for-24-7-availability-and-low-latency": "/lessons/ch46s2",
"/lessons/deutsche-bank-and-bnp-paribas": "/lessons/ch37s4",
"/lessons/device-tokens-and-mobile-wallets": "/lessons/ch22s5",
"/lessons/digital-wallet-architecture-where-the-money-actually-sits": "/lessons/ch32s1",
"/lessons/direct-debits-and-pull-collections": "/lessons/ch2s2",
"/lessons/dmt-domestic-money-transfer": "/lessons/ch33s9",
"/lessons/documentary-credit-definition-main-actors-and-how-it-works": "/lessons/ch66s2",
"/lessons/documentary-credit-with-a-confirming-bank": "/lessons/ch66s3",
"/lessons/documentary-credit-with-a-notifying-bank-and-documentary-collection": "/lessons/ch66s4",
"/lessons/documents-against-payment-and-documents-against-acceptance": "/lessons/ch51s3",
"/lessons/domestic-versus-cross-border-retail-versus-wholesale": "/lessons/ch2s7",
"/lessons/dora-operational-resilience-testing-third-parties-and-incident-reporting": "/lessons/ch86s2",
"/lessons/double-entry-bookkeeping": "/lessons/ch71s1",
"/lessons/duplicate-and-request-for-duplicate-camt-033-and-camt-034": "/lessons/ch73s18",
"/lessons/e-mandate-service-and-its-iso-20022-messages": "/lessons/ch62s3",
"/lessons/e-money-as-a-claim": "/lessons/ch69s4",
"/lessons/e-money-wallets-and-newer-instruments": "/lessons/ch2s5",
"/lessons/earmarking-and-fund-reservation-holding-money-before-the-payment-settles": "/lessons/ch47s11",
"/lessons/eba-clearing-step2-how-it-clears-sepa-payments-and-settles-in-target2": "/lessons/ch88s2",
"/lessons/ebpp-and-eipp-electronic-bill-and-invoice-presentment-and-payment": "/lessons/ch34s8",
"/lessons/edifact-the-older-standard-that-still-carries-trade-and-payment-data": "/lessons/ch8s12",
"/lessons/embedded-finance-payments-inside-another-company-s-product": "/lessons/ch85s1",
"/lessons/emv-chip-and-arqc-how-a-chip-card-proves-it-is-genuine": "/lessons/ch78s1",
"/lessons/encryption-in-transit-and-at-rest-key-management-and-hsms": "/lessons/ch43s3",
"/lessons/end-of-day-processing-close-and-start-of-day-checks": "/lessons/ch44s3",
"/lessons/end-to-end-payment-platform-design": "/lessons/ch35s1",
"/lessons/engine-performance-and-capacity-throughput-latency-budgets-and-load": "/lessons/ch79s7",
"/lessons/entering-a-new-market-licensing-local-rails-and-the-regulatory-map": "/lessons/ch83s3",
"/lessons/epn-the-electronic-payments-network": "/lessons/ch92s10",
"/lessons/error-correction-in-ledgers-reversals-adjustments-and-the-audit-trail": "/lessons/ch90s8",
"/lessons/error-taxonomy-http-status-is-not-the-payment-status": "/lessons/ch80s4",
"/lessons/esmig-multi-currency-support-and-the-legal-framework-guideline-eu-of": "/lessons/ch56s6",
"/lessons/euro1-and-step1-eba-clearing-large-value-and-retail-services": "/lessons/ch88s8",
"/lessons/eurogiro-and-tipanet-postal-and-cooperative-bank-networks": "/lessons/ch94s9",
"/lessons/eurosic-euro-clearing-in-switzerland": "/lessons/ch11s12",
"/lessons/event-driven-payments-and-kafka-topics-partitions-ordering-and-replay": "/lessons/ch47s9",
"/lessons/exception-queues": "/lessons/ch36s5",
"/lessons/exceptions-and-investigations-camt-056-camt-029-and-pacs-004-returns": "/lessons/ch61s5",
"/lessons/exceptions-returns-recalls-and-investigations": "/lessons/ch4s7",
"/lessons/exercise-address-three-payments-in-t2": "/lessons/ch57s7",
"/lessons/exercise-build-a-uat-pack-for-a-pacs-008-change": "/lessons/ch42s7",
"/lessons/exercise-decide-reject-or-return": "/lessons/ch58s7",
"/lessons/exercise-design-a-2026-ready-payment-product": "/lessons/ch55s7",
"/lessons/exercise-design-an-instant-payment-flow-initiation-to-confirmation-with": "/lessons/ch46s7",
"/lessons/exercise-design-the-integration-for-a-new-payment-rail-choose-patterns": "/lessons/ch47s7",
"/lessons/exercise-run-the-operations-shift": "/lessons/ch44s7",
"/lessons/exercise-security-review-of-a-payment-api": "/lessons/ch43s7",
"/lessons/exercise-trace-one-payment-through-every-possible-failure-scenario-one": "/lessons/ch41s7",
"/lessons/exercise-write-a-business-case-for-an-instant-payments-product": "/lessons/ch45s7",
"/lessons/failure-at-each-lifecycle-stage": "/lessons/ch72s5",
"/lessons/false-positives-and-alert-triage": "/lessons/ch23s5",
"/lessons/faster-payment-non-functional-targets-latency-availability-and-recovery": "/lessons/ch46s9",
"/lessons/faster-payments-in-depth-the-15-second-service-limits-and-access-models": "/lessons/ch91s3",
"/lessons/faster-payments-near-real-time-for-everyday-payments": "/lessons/ch12s2",
"/lessons/fatca-gatca-and-the-common-reporting-standard": "/lessons/ch95s9",
"/lessons/fcdps-china-s-foreign-currency-domestic-payments": "/lessons/ch13s11",
"/lessons/fednow-in-depth-the-federal-reserve-instant-payment-service-participation": "/lessons/ch92s5",
"/lessons/fednow-instant-payments-around-the-clock": "/lessons/ch10s3",
"/lessons/fedwire-and-chips-iso-20022-migrations-complete": "/lessons/ch10s8",
"/lessons/fedwire-and-chips-message-detail-the-fields-that-carry-a-us-payment": "/lessons/ch92s8",
"/lessons/fedwire-in-depth-real-time-gross-settlement-the-federal-reserve-and": "/lessons/ch92s1",
"/lessons/fedwire-the-federal-reserve-s-rtgs-system": "/lessons/ch10s2",
"/lessons/fema-compliance-for-payments-it-projects": "/lessons/ch33s6",
"/lessons/ffiec-guidance-and-us-payment-regulation-examinations-reg-e-and-the-nacha": "/lessons/ch86s7",
"/lessons/fiat-money": "/lessons/ch69s2",
"/lessons/field-50a-ordering-customer-in-sequence-a-vs-sequence-b": "/lessons/ch50s3",
"/lessons/field-52a-ordering-institution-when-and-why-it-appears": "/lessons/ch53s2",
"/lessons/field-53b-sender-s-correspondent-and-how-cover-differs": "/lessons/ch53s5",
"/lessons/field-57a-account-with-institution-when-and-why-it-appears": "/lessons/ch53s3",
"/lessons/field-70-remittance-information-and-field-71g-receiver-s-charges": "/lessons/ch53s6",
"/lessons/field-structure-how-to-read-an-mt-message": "/lessons/ch5s6",
"/lessons/fin-interact-and-fileact": "/lessons/ch54s6",
"/lessons/fines-enforcement-and-lessons": "/lessons/ch23s7",
"/lessons/finplus-the-channel-that-carries-iso-20022-on-swiftnet": "/lessons/ch54s10",
"/lessons/foreign-exchange-in-cross-border-payments-conversion-spreads-and-who": "/lessons/ch94s5",
"/lessons/foreign-exchange-rates-spreads-and-conversion": "/lessons/ch15s3",
"/lessons/forward-dated-payment-rules-in-depth": "/lessons/ch72s6",
"/lessons/fraud-case-handling-step-by-step-alert-customer-contact-blocking": "/lessons/ch95s5",
"/lessons/fraud-controls-monitoring-and-incident-response": "/lessons/ch43s6",
"/lessons/fraud-detection-in-detail-rules-engines-behaviour-velocity-device-and": "/lessons/ch95s4",
"/lessons/fraud-prevention-under-psd3-and-customer-education": "/lessons/ch65s5",
"/lessons/fraud-sanctions-and-compliance-services": "/lessons/ch25s4",
"/lessons/fraud-typologies-in-payments-app-scams-mule-accounts-and-business-email": "/lessons/ch87s1",
"/lessons/frictionless-flow-versus-challenge-flow": "/lessons/ch22s3",
"/lessons/from-files-and-swift-to-real-time-apis": "/lessons/ch26s1",
"/lessons/from-gross-payments-to-net-positions": "/lessons/ch17s2",
"/lessons/from-mt900-and-mt910-to-camt-054-debit-and-credit-notifications-across-the": "/lessons/ch52s8",
"/lessons/from-strategy-to-backlog-product-requirements-and-the-roadmap": "/lessons/ch82s5",
"/lessons/functions-of-money": "/lessons/ch69s1",
"/lessons/funds-repatriation-and-a-full-worked-example": "/lessons/ch50s7",
"/lessons/gateway-aggregator-and-third-party-service-integration": "/lessons/ch47s4",
"/lessons/gateway-apis": "/lessons/ch30s3",
"/lessons/gateway-fees-and-commercial-models": "/lessons/ch30s7",
"/lessons/gateway-services": "/lessons/ch30s2",
"/lessons/gdpr-and-payment-data-what-counts-as-personal-data-in-a-payment": "/lessons/ch81s1",
"/lessons/general-ledger-postings-for-a-payment-exact-entries-with-worked-numbers": "/lessons/ch90s4",
"/lessons/generative-ai-and-large-language-models-in-plain-words": "/lessons/ch96s3",
"/lessons/go-to-market-for-a-payment-product-certification-pilot-and-launch": "/lessons/ch82s6",
"/lessons/gpi-instant-cross-border-payments-on-instant-rails": "/lessons/ch73s7",
"/lessons/gridlock-and-how-it-is-resolved": "/lessons/ch77s3",
"/lessons/gridlock-and-how-systems-resolve-it": "/lessons/ch19s4",
"/lessons/group-header-the-message-envelope": "/lessons/ch7s2",
"/lessons/guardrails-and-human-in-the-loop-design": "/lessons/ch98s6",
"/lessons/handling-exceptions-well-a-practical-playbook": "/lessons/ch16s7",
"/lessons/hands-on-ba-deliverables-checklist": "/lessons/ch29s6",
"/lessons/hands-on-exercise-pain-001-to-canonical-model-to-pacs-008": "/lessons/ch38s7",
"/lessons/host-to-host-connectivity-in-depth": "/lessons/ch47s12",
"/lessons/how-3d-secure-2-works": "/lessons/ch22s2",
"/lessons/how-52a-and-57a-change-across-the-serial-chain": "/lessons/ch53s4",
"/lessons/how-a-bank-chooses-a-csm-cost-reach-cut-offs-liquidity-and-resilience": "/lessons/ch88s5",
"/lessons/how-a-bic-routes-a-message-across-swiftnet": "/lessons/ch54s5",
"/lessons/how-a-us-payment-flows-end-to-end": "/lessons/ch10s6",
"/lessons/how-addressing-works-in-the-rtgs-component-of-t2": "/lessons/ch57s1",
"/lessons/how-banks-manage-liquidity-day-to-day": "/lessons/ch19s7",
"/lessons/how-bas-write-gateway-integration-requirements": "/lessons/ch30s6",
"/lessons/how-machine-learning-works-at-the-level-a-ba-needs": "/lessons/ch96s2",
"/lessons/how-pain-001-initiates-pacs-008-step-by-step": "/lessons/ch60s3",
"/lessons/how-rtgs-reduces-settlement-risk": "/lessons/ch20s4",
"/lessons/how-screening-works-in-a-payment-flow": "/lessons/ch23s3",
"/lessons/how-sepa-works-across-countries-a-worked-example": "/lessons/ch11s7",
"/lessons/how-systems-connect": "/lessons/ch36s6",
"/lessons/how-the-npp-settles-the-fast-settlement-service-and-becs": "/lessons/ch74s13",
"/lessons/how-the-players-interact-a-single-payment-story": "/lessons/ch3s7",
"/lessons/how-the-rails-differ-limits-timing-and-cost": "/lessons/ch9s7",
"/lessons/how-the-three-systems-differ": "/lessons/ch12s5",
"/lessons/how-to-read-a-real-mt103-worked-example": "/lessons/ch5s7",
"/lessons/how-upi-fednow-faster-payments-and-sepa-instant-do-it-differently": "/lessons/ch46s6",
"/lessons/harbourgate-bank-and-standard-chartered": "/lessons/ch37s2",
"/lessons/hub-components-what-a-hub-is-and-what-it-contains": "/lessons/ch48s1",
"/lessons/hub-operations-running-a-hub-day-to-day": "/lessons/ch48s10",
"/lessons/hub-operations-running-a-payment-hub-day-to-day": "/lessons/ch48s9",
"/lessons/hvps-and-cbpr-the-high-value-rulebook-and-which-rulebook-applies": "/lessons/ch8s9",
"/lessons/hybrid-payment-systems": "/lessons/ch17s9",
"/lessons/hype-versus-reality-and-what-this-means-for-a-ba": "/lessons/ch96s8",
"/lessons/iban-and-the-sepa-account-identifier": "/lessons/ch11s2",
"/lessons/idempotency-and-duplicate-prevention": "/lessons/ch68s2",
"/lessons/idempotency-in-depth-keys-replay-conflict-and-storage": "/lessons/ch80s5",
"/lessons/imps-instant-transfers-around-the-clock": "/lessons/ch9s3",
"/lessons/inbound-and-outbound-liquidity-transfers-via-transit-accounts": "/lessons/ch59s6",
"/lessons/incident-communication-who-is-told-what-they-are-told-and-when": "/lessons/ch68s8",
"/lessons/incident-management-and-reporting-the-first-72-hours-of-a-payment-outage": "/lessons/ch81s6",
"/lessons/incident-management-outages-and-business-continuity": "/lessons/ch44s6",
"/lessons/inda-inga-cove-and-clrg-codes": "/lessons/ch14s6",
"/lessons/initiation-where-every-payment-begins": "/lessons/ch4s1",
"/lessons/inside-t2-clm-central-liquidity-management-and-the-main-cash-account-mca": "/lessons/ch56s3",
"/lessons/inside-t2-rtgs-real-time-gross-settlement": "/lessons/ch56s4",
"/lessons/instant-payment-between-two-tips-participants-process-flows": "/lessons/ch59s2",
"/lessons/instant-settlement-liquidity-and-prefunding": "/lessons/ch46s5",
"/lessons/interac-e-transfer-and-interac-debit": "/lessons/ch101s5",
"/lessons/interbank-settlement-moving-value-between-banks": "/lessons/ch4s5",
"/lessons/interbank-space-pacs-008-pacs-002-and-pacs-004-step-by-step": "/lessons/ch61s4",
"/lessons/interchange-and-scheme-fees": "/lessons/ch31s5",
"/lessons/interchange-fees-and-how-money-moves": "/lessons/ch21s5",
"/lessons/interchange-modelling-how-the-fee-is-built-and-who-earns-what": "/lessons/ch78s4",
"/lessons/intermediary-banks-and-correspondent-banking": "/lessons/ch3s3",
"/lessons/internal-ledger-clearing-and-settlement-reconciliation": "/lessons/ch40s3",
"/lessons/interview-q-and-a-for-payments-roles": "/lessons/ch35s6",
"/lessons/intraday-credit-and-collateral-at-the-central-bank": "/lessons/ch77s4",
"/lessons/intraday-liquidity-and-central-bank-accounts": "/lessons/ch19s2",
"/lessons/intraday-liquidity-operations-and-monitoring": "/lessons/ch44s4",
"/lessons/intraday-processing-memo-postings-value-dating-and-back-value-dating": "/lessons/ch90s5",
"/lessons/invest-testing-whether-a-story-is-ready-to-build": "/lessons/ch103s4",
"/lessons/investigation-cancellation-before-the-money-moves": "/lessons/ch75s9",
"/lessons/investigation-recall-and-cancellation": "/lessons/ch75s8",
"/lessons/investigation-return-of-funds": "/lessons/ch75s10",
"/lessons/investigation-the-charges-discrepancy": "/lessons/ch75s6",
"/lessons/investigation-the-compliance-hold": "/lessons/ch75s5",
"/lessons/investigation-the-delayed-payment": "/lessons/ch75s4",
"/lessons/investigation-the-duplicate-payment": "/lessons/ch75s7",
"/lessons/investigation-the-missing-mt103": "/lessons/ch75s1",
"/lessons/investigation-the-missing-mt202-cov": "/lessons/ch75s2",
"/lessons/investigation-the-wrong-intermediary": "/lessons/ch75s3",
"/lessons/investigations-and-reason-codes": "/lessons/ch16s5",
"/lessons/investigations-duplicate-payments-timeouts-and-pending-payments": "/lessons/ch41s4",
"/lessons/ip-and-rtpg-the-groups-that-harmonise-instant-payments": "/lessons/ch74s17",
"/lessons/iso-20022-and-one-leg-out-what-changes-next": "/lessons/ch55s1",
"/lessons/iso-20022-apis": "/lessons/ch26s3",
"/lessons/iso-20022-fundamentals-with-annotated-xml-samples": "/lessons/ch6s8",
"/lessons/iso-20022-messages-and-reason-codes-for-exceptions-pacs-002-pacs-004": "/lessons/ch41s6",
"/lessons/iso-20022-migration-and-compliance-what-richer-data-changes-for-screening": "/lessons/ch86s8",
"/lessons/iso-8583-in-depth-message-types-data-elements-and-the-clearing-message": "/lessons/ch31s8",
"/lessons/issuance-process-step-by-step": "/lessons/ch49s4",
"/lessons/jira-backlog-hierarchy-estimation-and-refinement-that-work": "/lessons/ch103s11",
"/lessons/joining-a-payment-scheme-membership-adherence-and-the-application": "/lessons/ch83s1",
"/lessons/jpmorgan-chase-and-citibank": "/lessons/ch37s1",
"/lessons/key-fields-explained-with-examples": "/lessons/ch7s5",
"/lessons/kpi-and-kri-payment-analytics-in-depth": "/lessons/ch44s8",
"/lessons/kyc-and-cdd-customer-due-diligence-in-payment-onboarding": "/lessons/ch87s4",
"/lessons/kyc-and-customer-due-diligence": "/lessons/ch24s2",
"/lessons/lead-bank-consortium-and-syndicate-models": "/lessons/ch13s13",
"/lessons/ledger-general-ledger-and-accounting-integration": "/lessons/ch47s3",
"/lessons/ledger-posting-versus-settlement": "/lessons/ch68s5",
"/lessons/ledger-reconciliation-and-reporting": "/lessons/ch25s6",
"/lessons/ledger-versus-available-balance": "/lessons/ch70s2",
"/lessons/lei-fatf-recommendation-16-and-mandatory-versus-optional-elements": "/lessons/ch67s6",
"/lessons/line-by-line-walkthrough-of-a-pacs-008": "/lessons/ch7s6",
"/lessons/link-the-uk-atm-network": "/lessons/ch91s9",
"/lessons/liquidity-in-nostro-accounts": "/lessons/ch13s5",
"/lessons/liquidity-management-in-clearing-intraday-liquidity-queues-and-gridlock": "/lessons/ch89s4",
"/lessons/liquidity-optimisation-queues-offsets-and-how-banks-fund-a-settlement-day": "/lessons/ch77s2",
"/lessons/liquidity-pools-and-shared-arrangements": "/lessons/ch19s5",
"/lessons/liquidity-saving-mechanisms-and-queuing": "/lessons/ch19s3",
"/lessons/liquidity-transfers-in-tips-the-deposit-model-and-the-three-basic-rules": "/lessons/ch59s4",
"/lessons/local-payment-methods-by-market-what-changes-when-you-cross-a-border": "/lessons/ch83s4",
"/lessons/loro-mirror-and-shadow-accounts": "/lessons/ch71s5",
"/lessons/lynx-canada-s-high-value-rtgs-system": "/lessons/ch10s9",
"/lessons/lynx-canadas-high-value-rtgs-in-depth": "/lessons/ch101s2",
"/lessons/machine-learning-in-fraud-detection": "/lessons/ch24s6",
"/lessons/managing-residual-risk-in-practice": "/lessons/ch20s7",
"/lessons/managing-scheme-change-rulebook-updates-and-the-change-calendar": "/lessons/ch83s7",
"/lessons/managing-the-ai-product-backlog": "/lessons/ch98s7",
"/lessons/mandate-management-in-depth-the-lifecycle-of-a-direct-debit-mandate": "/lessons/ch62s8",
"/lessons/mandatory-optional-and-conditional-fields-schema-validation-external": "/lessons/ch39s6",
"/lessons/mapping-types-direct-split-derived-and-needs-care": "/lessons/ch8s3",
"/lessons/market-practice-pmpg-cbpr-sepa-fedwire-chaps-and-fednow": "/lessons/ch67s4",
"/lessons/mastercard-message-flow": "/lessons/ch31s3",
"/lessons/measuring-an-ai-feature-the-metrics-that-matter": "/lessons/ch98s8",
"/lessons/measuring-product-success-slas-kpis-and-the-numbers-that-matter": "/lessons/ch82s7",
"/lessons/merchant-underwriting-mcc-kyb-and-risk-rating": "/lessons/ch78s3",
"/lessons/message-conversion-in-depth-translating-mt-to-mx-without-losing-meaning": "/lessons/ch8s14",
"/lessons/message-identification-correlation-group-header-vs-transaction-info-and": "/lessons/ch39s5",
"/lessons/message-repair-in-depth": "/lessons/ch41s9",
"/lessons/message-routing-from-channel-to-rail": "/lessons/ch36s2",
"/lessons/message-user-groups-in-depth-how-communities-agree-on-message-use": "/lessons/ch54s15",
"/lessons/messages-and-statuses-pacs-008-001-08-and-pacs-002-001-10": "/lessons/ch59s3",
"/lessons/method-specific-cancellations-cancelling-a-direct-serial-or-cover-payment": "/lessons/ch14s8",
"/lessons/microservices-for-payments-service-boundaries-and-data-ownership": "/lessons/ch79s6",
"/lessons/minute-by-minute-timeline-for-one-batch-payment": "/lessons/ch72s2",
"/lessons/minute-by-minute-timeline-for-one-cross-border-payment": "/lessons/ch72s3",
"/lessons/minute-by-minute-timeline-for-one-instant-payment": "/lessons/ch72s1",
"/lessons/model-requirements-and-evaluation": "/lessons/ch98s4",
"/lessons/money-and-payment-instruments": "/lessons/ch69s6",
"/lessons/money-on-a-bank-balance-sheet": "/lessons/ch69s5",
"/lessons/more-banks-and-what-to-learn-from-them": "/lessons/ch37s7",
"/lessons/mt-message-blocks-1-to-5-how-to-read-a-raw-message": "/lessons/ch5s10",
"/lessons/mt-versus-mx-worked-comparison-the-same-payment-as-mt103-and-as-pacs-008": "/lessons/ch6s9",
"/lessons/mt101-structure-sequence-a-and-sequence-b": "/lessons/ch50s2",
"/lessons/mt101-to-pain-001-the-same-corporate-instruction-mapped-field-by-field": "/lessons/ch8s8",
"/lessons/mt102-many-customer-transfers-in-one-message": "/lessons/ch5s12",
"/lessons/mt103-and-mt202-reject-and-return-flows-what-happens-when-a-payment-comes": "/lessons/ch58s8",
"/lessons/mt103-stp-variants-the-77t-envelope-and-message-user-group-registration": "/lessons/ch53s8",
"/lessons/mt103-the-customer-payment": "/lessons/ch5s2",
"/lessons/mt104-direct-debits-and-requests-for-debit-transfer": "/lessons/ch5s16",
"/lessons/mt191-requesting-payment-of-charges-interest-and-other-expenses": "/lessons/ch5s14",
"/lessons/mt195-mt196-mt199-and-mt299-queries-answers-and-free-format-messages": "/lessons/ch5s15",
"/lessons/mt198-the-proprietary-message": "/lessons/ch5s19",
"/lessons/mt200-mt201-mt203-and-mt204-financial-institution-transfers-and-direct": "/lessons/ch5s17",
"/lessons/mt202-bank-to-bank-cover-payments": "/lessons/ch5s3",
"/lessons/mt210-notice-that-funds-are-coming": "/lessons/ch5s13",
"/lessons/mt400-advice-of-payment-and-announcing-the-proceeds": "/lessons/ch51s6",
"/lessons/mt670-and-mt671-exchanging-standing-settlement-instructions-through-swift": "/lessons/ch5s18",
"/lessons/mt900-and-mt910-confirmations-of-debit-and-credit": "/lessons/ch5s4",
"/lessons/mt910-confirmation-of-credit-in-detail": "/lessons/ch52s2",
"/lessons/mt920-the-request-message-that-asks-for-a-balance-report": "/lessons/ch52s9",
"/lessons/mt940-and-mt942-account-statements": "/lessons/ch5s5",
"/lessons/mt940-balances-f60a-opening-balance-f62a-closing-balance-booked-funds": "/lessons/ch52s5",
"/lessons/mt940-customer-statement-in-detail": "/lessons/ch52s3",
"/lessons/mt941-the-balance-report": "/lessons/ch52s10",
"/lessons/mt950-statement-message-in-detail": "/lessons/ch52s4",
"/lessons/mtls-api-security-and-secure-connectivity": "/lessons/ch43s4",
"/lessons/multi-agent-systems-and-crewai": "/lessons/ch96s9",
"/lessons/multilateral-netting-and-the-clearing-house": "/lessons/ch17s4",
"/lessons/nach-bulk-debits-credits-and-recurring-payments": "/lessons/ch9s6",
"/lessons/nach-debit-and-credit-presentation-settlement-and-returns": "/lessons/ch33s2",
"/lessons/nach-mandate-processing-in-depth-from-creation-to-activation": "/lessons/ch33s1",
"/lessons/name-matching-and-fuzzy-logic": "/lessons/ch23s4",
"/lessons/national-csms-across-europe-how-they-differ-and-when-a-bank-uses-more-than": "/lessons/ch88s3",
"/lessons/neft-batch-settlement-and-why-it-still-matters": "/lessons/ch9s4",
"/lessons/negative-edge-and-boundary-criteria-where-payments-break": "/lessons/ch103s7",
"/lessons/netting-versus-gross-settlement-bilateral-and-multilateral-netting-with": "/lessons/ch89s1",
"/lessons/never-reversing-finality-erroneous-payments-as-new-instructions": "/lessons/ch77s10",
"/lessons/nfc-and-contactless": "/lessons/ch31s6",
"/lessons/non-functional-stories-performance-resilience-security-and-audit": "/lessons/ch103s8",
"/lessons/nostro-account-optimisation-liquidity-pooling-sweeping-and-trapped-cash": "/lessons/ch94s6",
"/lessons/nostro-and-vostro-relationships-and-the-inda-inga-settlement-method-in": "/lessons/ch58s4",
"/lessons/nostro-and-vostro-two-names-for-the-same-account": "/lessons/ch13s2",
"/lessons/nostro-mirrors-in-depth": "/lessons/ch13s12",
"/lessons/nostro-reconciliation-and-account-statements": "/lessons/ch13s6",
"/lessons/nostro-reconciliation-in-depth": "/lessons/ch40s2",
"/lessons/notification-advising-and-confirmation": "/lessons/ch49s5",
"/lessons/notional-pooling-offsetting-without-moving-across-currencies-and-countries": "/lessons/ch76s5",
"/lessons/npp-australia-instant-payments-and-payid": "/lessons/ch74s1",
"/lessons/npp-credit-transfers-and-returns-inward-outward-solicited-and-unsolicited": "/lessons/ch74s11",
"/lessons/npp-overlay-services-osko-bpay-and-payto": "/lessons/ch74s10",
"/lessons/npp-rejections-and-recalls-clearing-settlement-and-camt-056": "/lessons/ch74s12",
"/lessons/nsfr-and-lcr-in-depth-the-basel-liquidity-ratios": "/lessons/ch19s8",
"/lessons/nss-the-national-settlement-service": "/lessons/ch10s10",
"/lessons/oauth2-grants-scopes-and-token-lifetimes-in-security": "/lessons/ch43s8",
"/lessons/oauth2-grants-scopes-and-tokens-in-open-banking": "/lessons/ch26s9",
"/lessons/observability-metrics-logs-traces-and-alerting-for-payments": "/lessons/ch79s5",
"/lessons/on-us-transactions-intrabank-groups-push-vs-pull-revisited": "/lessons/ch64s7",
"/lessons/open-banking-meets-crypto-two-forces-together": "/lessons/ch55s5",
"/lessons/open-banking-reshaping-payments": "/lessons/ch55s3",
"/lessons/openapi-contracts-designing-a-payment-api-contract": "/lessons/ch47s8",
"/lessons/operational-controls-queues-and-exception-handling": "/lessons/ch44s5",
"/lessons/operational-dashboards-kpis-resilience-and-disaster-recovery": "/lessons/ch68s7",
"/lessons/operational-resilience-and-dora-staying-open-when-things-break": "/lessons/ch81s5",
"/lessons/orchestration-failure-handling-timeouts-retries-compensation-and-sagas": "/lessons/ch79s4",
"/lessons/our-sha-and-ben-who-pays-the-charges": "/lessons/ch15s1",
"/lessons/out-of-order-events-messages-and-acknowledgements-arriving-out-of-order": "/lessons/ch68s4",
"/lessons/owning-an-ai-product-in-payments": "/lessons/ch98s1",
"/lessons/pacs-002-payment-status-report-in-depth": "/lessons/ch58s2",
"/lessons/pacs-004-payment-return-in-depth": "/lessons/ch58s3",
"/lessons/pacs-009-adv-the-advice-that-accompanies-a-financial-institution-transfer": "/lessons/ch39s10",
"/lessons/pacs-010-the-financial-institution-direct-debit": "/lessons/ch39s13",
"/lessons/pacs-028-payment-status-request-asking-where-a-payment-is": "/lessons/ch73s3",
"/lessons/pagination-filtering-and-sorting-returning-large-result-sets-safely": "/lessons/ch80s2",
"/lessons/pain-001-001-09-customer-credit-transfer-initiation-what-it-is-and-what-it": "/lessons/ch60s1",
"/lessons/pain-001-in-bank-to-bank-space-the-relay-scenario-bank-a-forwards": "/lessons/ch60s5",
"/lessons/pain-001-in-customer-to-bank-space": "/lessons/ch60s4",
"/lessons/pain-002-001-10-customer-payment-status-report-statuses-and-reason-codes": "/lessons/ch60s2",
"/lessons/pain-013-creditor-payment-activation-request-structure-fields-and-mandate": "/lessons/ch60s8",
"/lessons/pain-014-and-the-request-to-pay-flow-activation-status-and-the-payto": "/lessons/ch60s9",
"/lessons/participants-access-risk-and-fraud": "/lessons/ch101s7",
"/lessons/participation-types-direct-indirect-multi-addressee-and-addressable-bic": "/lessons/ch57s3",
"/lessons/parties-involved-and-their-roles": "/lessons/ch49s3",
"/lessons/partner-onboarding-certification-and-change-management": "/lessons/ch47s6",
"/lessons/paying-from-a-subsidiary-account-and-paying-on-behalf-of-subsidiaries": "/lessons/ch50s6",
"/lessons/paying-from-multiple-debit-accounts": "/lessons/ch50s5",
"/lessons/payment-acceptance-at-pos-authorization-settlement-and-reconciliation": "/lessons/ch32s6",
"/lessons/payment-aggregators-vs-gateways": "/lessons/ch30s5",
"/lessons/payment-channels-hubs-engines-and-gateways": "/lessons/ch35s2",
"/lessons/payment-controls-the-swift-service-that-screens-payments-in-flight": "/lessons/ch54s11",
"/lessons/payment-data-as-an-asset-what-iso-20022-data-enables": "/lessons/ch85s3",
"/lessons/payment-engine-modules-the-anatomy-of-an-engine": "/lessons/ch79s1",
"/lessons/payment-hub-architecture-inside-a-bank": "/lessons/ch36s1",
"/lessons/payment-identifiers-parties-accounts-and-amount-precision": "/lessons/ch38s5",
"/lessons/payment-information-the-batch-level-details": "/lessons/ch7s3",
"/lessons/payment-initiation-and-the-developer-experience": "/lessons/ch26s7",
"/lessons/payment-instruments": "/lessons/ch1s3",
"/lessons/payment-pre-validation-checking-the-beneficiary-before-sending": "/lessons/ch73s9",
"/lessons/payment-processors-fees-and-how-they-are-shared": "/lessons/ch63s6",
"/lessons/payment-product-strategy-choosing-who-you-serve-and-how-you-win": "/lessons/ch82s1",
"/lessons/payment-repair-return-recall-and-cancellation": "/lessons/ch41s3",
"/lessons/payment-schemes-and-payment-service-providers": "/lessons/ch3s5",
"/lessons/payment-state-machines-and-correlation": "/lessons/ch68s1",
"/lessons/payment-systems-modernisation-the-canada-example": "/lessons/ch64s6",
"/lessons/payment-versus-payment": "/lessons/ch20s5",
"/lessons/payment-versus-settlement": "/lessons/ch1s5",
"/lessons/payment-versus-transfer": "/lessons/ch1s2",
"/lessons/payment-warehousing-holding-future-dated-payments": "/lessons/ch72s7",
"/lessons/payments-certifications-compared": "/lessons/ch35s4",
"/lessons/payments-story-set-one-instant-payment-and-fraud-control": "/lessons/ch103s9",
"/lessons/payments-story-set-two-iso-20022-data-and-reconciliation": "/lessons/ch103s10",
"/lessons/paynow-and-fast-singapore-instant-payments": "/lessons/ch74s3",
"/lessons/payto-payer-controlled-mandates-on-the-npp": "/lessons/ch74s9",
"/lessons/pci-dss-what-it-requires-and-who-it-applies-to": "/lessons/ch78s2",
"/lessons/pfmi-principles-applied-to-a-faster-payment-system": "/lessons/ch86s9",
"/lessons/phixius-the-ach-information-exchange": "/lessons/ch10s11",
"/lessons/pin-and-emv-data": "/lessons/ch104s10",
"/lessons/pix-brazil-instant-payments-by-key": "/lessons/ch74s2",
"/lessons/pobo-paying-on-behalf-of": "/lessons/ch76s8",
"/lessons/pooling-offsetting-balances-without-moving-money": "/lessons/ch76s3",
"/lessons/pos-systems-overview-terminals-taps-and-swipes": "/lessons/ch32s5",
"/lessons/post-migration-checklist-for-a-ba-what-to-verify-now-that-mt103-and-mt202": "/lessons/ch8s7",
"/lessons/posting-rules": "/lessons/ch71s2",
"/lessons/practical-exercise-transform-an-mt103-into-pacs-008": "/lessons/ch39s7",
"/lessons/prefunded-settlement-models": "/lessons/ch18s4",
"/lessons/pricing-a-payment-product-the-cost-stack-and-the-price-the-customer-sees": "/lessons/ch82s3",
"/lessons/pricing-fees-interchange-and-commercial-models": "/lessons/ch45s3",
"/lessons/principal-risk-replacement-cost-and-liquidity-risk": "/lessons/ch20s3",
"/lessons/private-and-complex-fields": "/lessons/ch104s4",
"/lessons/process-mapping-and-bpmn-drawing-the-payment-flow-so-everyone-agrees": "/lessons/ch84s4",
"/lessons/processing-codes-and-transaction-semantics": "/lessons/ch104s5",
"/lessons/product-lifecycle-discovery-build-launch-grow-retire": "/lessons/ch45s2",
"/lessons/production-support-and-root-cause-analysis-keeping-payments-running": "/lessons/ch84s8",
"/lessons/prompt-patterns-that-work-for-payments-ba-work": "/lessons/ch97s7",
"/lessons/promptpay-thailand-instant-payments-by-id-or-mobile": "/lessons/ch74s4",
"/lessons/proxy-and-alias-initiation-in-depth-paying-to-a-phone-number-an-email": "/lessons/ch74s14",
"/lessons/psd2-and-open-banking": "/lessons/ch26s4",
"/lessons/psd2-vs-psd3-vs-the-payment-services-regulation-what-changes-and-when": "/lessons/ch86s1",
"/lessons/push-versus-pull-payments": "/lessons/ch1s4",
"/lessons/qr-codes-and-soundbox-payments-for-small-merchants": "/lessons/ch32s7",
"/lessons/queue-expiry-and-re-sequencing-in-depth": "/lessons/ch68s9",
"/lessons/queueing-and-retry-logic": "/lessons/ch36s3",
"/lessons/rate-limiting-and-quotas-protecting-the-api-and-the-client": "/lessons/ch80s3",
"/lessons/rbi-directions-and-indian-payment-regulation-what-applies-at-home-and": "/lessons/ch86s6",
"/lessons/reading-an-iso-20022-schema-xsd-patterns": "/lessons/ch67s1",
"/lessons/reading-iso-20022-names-pain-pacs-and-camt-explained": "/lessons/ch61s2",
"/lessons/real-time-data-and-streaming-kafka-events-and-the-payment-event-log": "/lessons/ch85s5",
"/lessons/real-time-gross-settlement": "/lessons/ch18s2",
"/lessons/real-time-rail-canadas-instant-system-now-live": "/lessons/ch101s4",
"/lessons/real-time-validation-screening-and-fraud-checks-in-milliseconds": "/lessons/ch46s4",
"/lessons/real-time-versus-batch-payments": "/lessons/ch2s6",
"/lessons/reason-codes-and-dispute-handling": "/lessons/ch22s7",
"/lessons/recalls-asking-for-the-money-back": "/lessons/ch16s4",
"/lessons/reconciliation-between-ledgers-what-breaks-how-breaks-are-investigated": "/lessons/ch90s7",
"/lessons/reconciliation-engines": "/lessons/ch36s4",
"/lessons/reconciliation-matching-hierarchies-and-suspense-account-management": "/lessons/ch68s6",
"/lessons/reconciling-statements-mt940-mt950-and-camt-053": "/lessons/ch52s6",
"/lessons/recurring-payment-failure-handling": "/lessons/ch34s5",
"/lessons/recurring-payments-compliance": "/lessons/ch34s7",
"/lessons/recurring-payments-explained": "/lessons/ch34s1",
"/lessons/regulators-compliance-and-oversight": "/lessons/ch3s6",
"/lessons/regulatory-expectations-for-ai-in-payments": "/lessons/ch99s5",
"/lessons/reject-vs-return-the-one-rule-that-decides": "/lessons/ch58s1",
"/lessons/rejects-returns-and-refunds-pacs-002-pacs-004-and-the-8-week-rule": "/lessons/ch62s5",
"/lessons/rejects-stopped-before-the-money-moves": "/lessons/ch16s2",
"/lessons/remt-001-the-remittance-advice": "/lessons/ch39s11",
"/lessons/requirements-gathering-for-payments-projects": "/lessons/ch28s1",
"/lessons/requirements-gathering-for-payments-workshops-elicitation-and-the-domain": "/lessons/ch84s1",
"/lessons/resilience-at-scale-transactions-breakers-and-recovery": "/lessons/ch48s6",
"/lessons/response-codes-in-depth-de39": "/lessons/ch104s6",
"/lessons/rest-apis-for-payments": "/lessons/ch26s2",
"/lessons/rest-resource-modelling-for-payments-resources-state-and-transitions": "/lessons/ch80s6",
"/lessons/retries-dead-letter-queues-timeouts-and-unknown-outcomes": "/lessons/ch68s3",
"/lessons/returns-the-money-comes-back": "/lessons/ch16s3",
"/lessons/reversals-advices-and-failure-handling": "/lessons/ch104s9",
"/lessons/reversals-pain-007-pacs-007-and-reason-codes-am05-ms02-ms03": "/lessons/ch62s6",
"/lessons/reviewing-and-validating-ai-output-the-quality-gate": "/lessons/ch97s5",
"/lessons/ripple-overview-ripplenet-xrp-and-on-demand-liquidity": "/lessons/ch27s10",
"/lessons/risks-ucp-600-and-isp98-rules-and-a-worked-example": "/lessons/ch49s7",
"/lessons/rma-the-authorisation-that-lets-banks-exchange-messages": "/lessons/ch54s8",
"/lessons/roadmaps-prioritisation-and-stakeholder-management": "/lessons/ch45s5",
"/lessons/roles-remitting-bank-and-collecting-bank": "/lessons/ch51s2",
"/lessons/routing-and-retries": "/lessons/ch30s4",
"/lessons/routing-clearing-and-settlement": "/lessons/ch25s5",
"/lessons/routing-restrictions-controlling-where-swift-messages-can-go": "/lessons/ch54s14",
"/lessons/rt1-and-how-it-differs-from-tips": "/lessons/ch59s8",
"/lessons/rtfs-and-rtns-settlement-models": "/lessons/ch17s10",
"/lessons/rtgs-high-value-settlement-with-finality": "/lessons/ch9s5",
"/lessons/rtgs-versus-deferred-net-settlement-when-each-is-used-and-the-trade-offs": "/lessons/ch89s6",
"/lessons/rtp-from-the-clearing-house-how-it-differs-from-fednow-and-when-a-bank": "/lessons/ch92s6",
"/lessons/rtp-funding-in-depth-positions-watermarks-supplemental-funding-and-the": "/lessons/ch74s16",
"/lessons/rtp-the-us-real-time-payment-network": "/lessons/ch74s7",
"/lessons/sadc-rtgs-and-comesa-regional-settlement-in-southern-and-eastern-africa": "/lessons/ch94s10",
"/lessons/salary-premium-for-payments-bas": "/lessons/ch35s5",
"/lessons/same-day-ach-the-windows-the-limits-and-what-it-changed-for-businesses": "/lessons/ch92s4",
"/lessons/sanctions-and-compliance-in-cross-border-payments-screening-and-de-risking": "/lessons/ch94s8",
"/lessons/sanctions-screening-in-detail-the-four-lists-the-50-percent-rule-and": "/lessons/ch95s2",
"/lessons/sanctions-screening-ofac-eu-and-un-regimes-and-what-happens-on-a-hit": "/lessons/ch86s4",
"/lessons/sar-and-str-filing-what-gets-reported-when-and-to-whom": "/lessons/ch87s3",
"/lessons/scheme-certification-and-test-packs-proving-the-product-works": "/lessons/ch83s2",
"/lessons/scheme-certification-what-schemes-and-clearing-systems-demand": "/lessons/ch42s4",
"/lessons/scheme-changes-regulatory-change-and-product-impact": "/lessons/ch45s6",
"/lessons/scheme-compliance-mandates-fines-and-the-certification-cycle": "/lessons/ch78s8",
"/lessons/scheme-rulebooks-as-control-how-visa-mastercard-and-sepa-rules-bind-a-bank": "/lessons/ch87s7",
"/lessons/score-ma-cug-and-trco-how-corporates-connect-to-swift": "/lessons/ch54s16",
"/lessons/sct-in-depth-the-credit-transfer-scheme-timelines-execution-and-the": "/lessons/ch93s1",
"/lessons/sct-inst-becomes-mandatory-schemes-instruments-and-the-sepa-area-map": "/lessons/ch61s7",
"/lessons/sct-inst-in-depth-the-10-second-rule-the-instant-payments-regulation-and": "/lessons/ch93s2",
"/lessons/sct-inst-instant-euro-payments": "/lessons/ch11s5",
"/lessons/sdd-core-and-b2b-two-schemes-two-risk-profiles": "/lessons/ch62s1",
"/lessons/sdd-in-depth-mandates-the-core-and-b2b-schemes-and-r-transactions": "/lessons/ch93s3",
"/lessons/sdmc-mdmc-and-umrn-bulk-file-accounting-and-the-nach-mandate-reference": "/lessons/ch33s11",
"/lessons/search-internals-inverted-indexes-posting-lists-and-sharding": "/lessons/ch79s9",
"/lessons/security-and-network-management": "/lessons/ch104s11",
"/lessons/sepa-credit-transfer-sct": "/lessons/ch11s3",
"/lessons/sepa-direct-debit-sdd": "/lessons/ch11s4",
"/lessons/sepa-instant-payments-regulation-phased-obligations-from-2025": "/lessons/ch11s10",
"/lessons/sepa-instruments-in-depth-sct-sct-inst-sdd-core-sdd-b2b": "/lessons/ch11s8",
"/lessons/sepa-one-leg-out-when-one-leg-leaves-sepa": "/lessons/ch93s8",
"/lessons/sepa-request-to-pay-asking-for-a-payment-instead-of-pulling-it": "/lessons/ch74s8",
"/lessons/sepa-scheme-participation-reachability-the-epc-register-and-what-happens": "/lessons/ch93s7",
"/lessons/serial-versus-cover-a-side-by-side-comparison": "/lessons/ch14s4",
"/lessons/serial-versus-cover-payments-mt103-mt202-cov-and-the-transparency-rules": "/lessons/ch94s4",
"/lessons/settlement-accounts-and-central-bank-money-how-a-bank-funds-its-settlement": "/lessons/ch89s3",
"/lessons/settlement-and-clearing-accounts": "/lessons/ch70s4",
"/lessons/settlement-and-reconciliation-in-depth": "/lessons/ch35s3",
"/lessons/settlement-between-issuer-acquirer-and-scheme": "/lessons/ch21s6",
"/lessons/settlement-commit-as-a-hard-gate": "/lessons/ch77s9",
"/lessons/settlement-cycle-design-choosing-when-and-how-often-to-settle": "/lessons/ch77s1",
"/lessons/settlement-cycles-and-cut-off-times-how-a-missed-cut-off-moves-the-value": "/lessons/ch89s2",
"/lessons/settlement-failures-what-happens-when-a-bank-cannot-settle": "/lessons/ch77s6",
"/lessons/settlement-finality-and-legal-certainty": "/lessons/ch18s7",
"/lessons/sfms-the-structured-financial-messaging-system": "/lessons/ch33s10",
"/lessons/simple-collection-payment-against-invoice-and-cash-on-delivery": "/lessons/ch66s5",
"/lessons/slas-kpis-and-measuring-product-health": "/lessons/ch45s4",
"/lessons/snl-and-the-alliance-products-the-software-that-connects-a-bank-to-swift": "/lessons/ch54s17",
"/lessons/sort-codes-and-account-numbers-how-uk-payments-find-the-right-account": "/lessons/ch12s8",
"/lessons/source-to-target-mapping-and-field-transformation": "/lessons/ch38s3",
"/lessons/spei-mexico-real-time-payments-by-clabe": "/lessons/ch74s5",
"/lessons/splitting-patterns-cutting-stories-without-cutting-value": "/lessons/ch103s5",
"/lessons/stablecoin-regulation-in-2026-mica-and-beyond": "/lessons/ch27s8",
"/lessons/stablecoins-and-crypto-payments": "/lessons/ch27s2",
"/lessons/standby-vs-commercial-letter-of-credit": "/lessons/ch49s2",
"/lessons/step2-t-and-continuous-gross-settlement-settling-sepa-payments-one-by-one": "/lessons/ch88s7",
"/lessons/strong-customer-authentication-and-psd3-enhancements": "/lessons/ch65s3",
"/lessons/sub-ledger-to-general-ledger": "/lessons/ch71s6",
"/lessons/subledgers-and-the-general-ledger-how-the-payment-hub-card-system-and": "/lessons/ch90s6",
"/lessons/subscribe-n-save-the-mycommerce-project-scenario": "/lessons/ch34s3",
"/lessons/suspense-and-transit-accounts-where-payments-park-and-how-they-clear": "/lessons/ch90s3",
"/lessons/suspicious-activity-reports": "/lessons/ch24s4",
"/lessons/sweeping-moving-surplus-cash-to-where-it-is-needed": "/lessons/ch76s2",
"/lessons/swift-browse-the-interactive-channel-of-swiftnet": "/lessons/ch54s13",
"/lessons/swift-category-4-messages-explained": "/lessons/ch51s5",
"/lessons/swift-customer-security-programme-and-network-security": "/lessons/ch43s5",
"/lessons/swift-go-low-value-cross-border-payments-fast-and-predictable": "/lessons/ch73s8",
"/lessons/swift-gpi-in-depth-the-tracker-the-uetr-and-the-service-promise": "/lessons/ch94s2",
"/lessons/swift-gpi-what-it-is-and-how-it-changed-tracking": "/lessons/ch15s4",
"/lessons/swift-message-types-groups-and-categories": "/lessons/ch54s3",
"/lessons/swift-mt103-to-iso-20022-pacs-008-message-mapping": "/lessons/ch29s2",
"/lessons/swift-universal-confirmation": "/lessons/ch15s8",
"/lessons/swift-y-copy-when-a-third-party-gets-a-copy-of-the-message": "/lessons/ch54s18",
"/lessons/swiftnet-how-banks-connect": "/lessons/ch54s2",
"/lessons/system-design-deep-dive-building-a-payment-hub": "/lessons/ch25s8",
"/lessons/system-design-deep-dive-card-authorization-at-scale": "/lessons/ch21s8",
"/lessons/system-design-deep-dive-clearing-house-architecture": "/lessons/ch17s8",
"/lessons/system-design-deep-dive-how-the-lifecycle-is-built-inside-a-bank": "/lessons/ch4s8",
"/lessons/system-design-deep-dive-nostro-account-management-systems": "/lessons/ch13s8",
"/lessons/system-design-deep-dive-payment-apis-at-scale": "/lessons/ch26s8",
"/lessons/system-design-deep-dive-processing-pacs-008-at-scale": "/lessons/ch7s8",
"/lessons/system-design-deep-dive-swift-connectivity-inside-a-bank": "/lessons/ch5s11",
"/lessons/t-accounts-and-wash-accounts-in-payment-accounting": "/lessons/ch67s5",
"/lessons/t2-with-a-cbpr-leg-multi-addressee-in-practice": "/lessons/ch57s6",
"/lessons/t2s-securities-settlement-and-tips-instant-settlement": "/lessons/ch56s5",
"/lessons/target2-and-t2-the-eurosystem-rtgs": "/lessons/ch11s6",
"/lessons/target2-does-not-exist-anymore-what-went-live-on-20-march-2023": "/lessons/ch56s1",
"/lessons/technical-rejection-vs-business-rejection": "/lessons/ch41s2",
"/lessons/test-data-environments-and-simulators": "/lessons/ch42s5",
"/lessons/test-levels-unit-sit-uat-and-regression": "/lessons/ch42s2",
"/lessons/test-strategy-for-payments-sit-uat-negative-testing-and-the-test-pack": "/lessons/ch84s6",
"/lessons/the-ba-angle-choosing-rails-and-handling-exceptions": "/lessons/ch101s8",
"/lessons/the-bank-of-england-rtgs-renewal-programme-what-changed-and-what-it-means": "/lessons/ch91s6",
"/lessons/the-bic-code-iso-9362-and-how-a-bic-identifies-an-entity": "/lessons/ch54s4",
"/lessons/the-business-model-behind-the-messages": "/lessons/ch6s4",
"/lessons/the-canadian-payments-landscape-at-a-glance": "/lessons/ch101s1",
"/lessons/the-canonical-model-core-entities-and-fields": "/lessons/ch38s2",
"/lessons/the-catalogue-at-a-glance-pain-pacs-camt-admi-and-head": "/lessons/ch39s1",
"/lessons/the-chargeback-chain-representment-pre-arbitration-and-arbitration": "/lessons/ch78s5",
"/lessons/the-chargeback-lifecycle": "/lessons/ch22s6",
"/lessons/the-collection-process-step-by-step": "/lessons/ch51s4",
"/lessons/the-control-framework-for-ai-that-touches-money": "/lessons/ch99s1",
"/lessons/the-core-banking-ledger-the-chart-of-accounts-and-double-entry": "/lessons/ch90s1",
"/lessons/the-cover-flow-step-by-step": "/lessons/ch14s3",
"/lessons/the-default-waterfall-who-pays-when-a-participant-fails": "/lessons/ch77s7",
"/lessons/the-eu-instant-payments-regulation-2024-886-the-10-second-rule-and": "/lessons/ch86s3",
"/lessons/the-eur-12-000-invoice-case-authorisation": "/lessons/ch99s6",
"/lessons/the-eur-60-000-pilot-case-control-ownership": "/lessons/ch99s8",
"/lessons/the-eur-8-000-api-calls-case-spend-caps": "/lessons/ch99s7",
"/lessons/the-european-payments-council-rulebooks-how-they-are-written-the-change": "/lessons/ch93s6",
"/lessons/the-exception-landscape-what-can-go-wrong": "/lessons/ch41s1",
"/lessons/the-failure-modes-hallucinated-fields-and-missing-legs": "/lessons/ch97s6",
"/lessons/the-foreign-exchange-market-how-currencies-are-bought-and-sold-for-payments": "/lessons/ch15s9",
"/lessons/the-four-corner-model-for-a-cheque-payment": "/lessons/ch64s3",
"/lessons/the-four-corner-sct-model-and-the-eur-48-250-worked-example": "/lessons/ch61s1",
"/lessons/the-four-corner-sdd-model-and-mandate-flows": "/lessons/ch62s2",
"/lessons/the-four-parties-and-the-card-transaction": "/lessons/ch21s1",
"/lessons/the-four-party-scheme-flow-step-by-step": "/lessons/ch63s5",
"/lessons/the-future-payment-stack-what-a-2030-payment-platform-looks-like": "/lessons/ch85s7",
"/lessons/the-herstatt-collapse-of-1974": "/lessons/ch20s2",
"/lessons/the-indian-payments-landscape-at-a-glance": "/lessons/ch9s1",
"/lessons/the-integration-landscape-inside-a-bank": "/lessons/ch47s1",
"/lessons/the-key-players-pisps-aisps-and-piisps": "/lessons/ch65s2",
"/lessons/the-main-players-and-the-three-corner-and-four-corner-models": "/lessons/ch63s4",
"/lessons/the-main-sanctions-lists": "/lessons/ch23s2",
"/lessons/the-message-catalogue-pacs-pain-and-camt": "/lessons/ch6s5",
"/lessons/the-messages-exchanged-in-the-sct-scheme-pain-pacs-camt": "/lessons/ch11s9",
"/lessons/the-mti-catalogue-in-depth": "/lessons/ch104s2",
"/lessons/the-pain-009-to-pain-018-mandate-message-family": "/lessons/ch60s10",
"/lessons/the-rtgs-directory-and-crdm-common-reference-data-management": "/lessons/ch57s2",
"/lessons/the-sdd-settlement-model-how-direct-debit-collections-settle-between-banks": "/lessons/ch62s9",
"/lessons/the-serial-flow-step-by-step": "/lessons/ch14s2",
"/lessons/the-swift-sanctions-screening-service-in-depth": "/lessons/ch23s8",
"/lessons/the-t2-iso-20022-message-catalogue-which-messages-the-eurosystem-uses": "/lessons/ch56s8",
"/lessons/the-technical-layer-every-message-is-addressed-to-the-system-itself": "/lessons/ch57s5",
"/lessons/the-threat-model-for-payment-systems": "/lessons/ch43s1",
"/lessons/the-three-target-services-t2-t2s-and-tips": "/lessons/ch56s2",
"/lessons/the-uk-payments-landscape-at-a-glance": "/lessons/ch12s1",
"/lessons/the-us-bank-secrecy-act-the-bsa-framework-behind-every-dollar-payment": "/lessons/ch81s4",
"/lessons/the-us-faster-payments-landscape-how-fedwire-chips-ach-fednow-and-rtp": "/lessons/ch92s7",
"/lessons/the-us-payments-landscape-at-a-glance": "/lessons/ch10s1",
"/lessons/the-vocabulary-of-ai-a-ba-s-glossary": "/lessons/ch96s7",
"/lessons/three-way-reconciliation": "/lessons/ch40s8",
"/lessons/throughput-requirements-for-payment-systems": "/lessons/ch68s10",
"/lessons/timeline-comparison-across-rails": "/lessons/ch72s4",
"/lessons/timelines-costs-and-who-bears-them": "/lessons/ch16s6",
"/lessons/timeouts-duplicate-prevention-and-idempotency": "/lessons/ch46s3",
"/lessons/tips-as-a-csm-for-instant-payments-settlement-in-central-bank-money-in": "/lessons/ch88s4",
"/lessons/tips-in-depth-how-target-instant-payment-settlement-works-and-how-banks": "/lessons/ch93s4",
"/lessons/tokenisation-and-programmable-money": "/lessons/ch27s5",
"/lessons/tokenization-and-network-tokens": "/lessons/ch22s4",
"/lessons/tracing-a-payment-through-either-method": "/lessons/ch14s7",
"/lessons/trade-finance-basics-why-exporters-and-importers-need-banks": "/lessons/ch66s1",
"/lessons/transaction-level-matching-references-amounts-currencies-and-value-dates": "/lessons/ch40s4",
"/lessons/transaction-manager-in-depth-the-central-record-of-an-iso-20022-payment": "/lessons/ch8s11",
"/lessons/transaction-manager-the-shared-record-of-an-iso-20022-payment": "/lessons/ch73s10",
"/lessons/transaction-monitoring": "/lessons/ch24s3",
"/lessons/transaction-monitoring-in-detail-scenarios-thresholds-tuning-and": "/lessons/ch95s7",
"/lessons/transaction-monitoring-systems-rules-thresholds-alert-triage-and-tuning": "/lessons/ch87s2",
"/lessons/translation-rules-how-mt-becomes-mx-and-back": "/lessons/ch8s2",
"/lessons/transparency-fees-rates-and-time-in-the-open": "/lessons/ch15s6",
"/lessons/true-hits-and-what-happens-next": "/lessons/ch23s6",
"/lessons/truncation-risk-the-silent-data-loss": "/lessons/ch8s4",
"/lessons/two-domestic-transactions-in-one-mt101": "/lessons/ch50s4",
"/lessons/types-of-bank-cheques": "/lessons/ch64s2",
"/lessons/types-of-payment-cards-and-their-services": "/lessons/ch63s1",
"/lessons/uak-and-unk-how-swift-knows-a-message-was-delivered": "/lessons/ch54s12",
"/lessons/uat-scenarios-and-end-to-end-test-cases": "/lessons/ch29s5",
"/lessons/ubs-and-goldman-sachs": "/lessons/ch37s6",
"/lessons/uetr-the-unique-tracking-reference": "/lessons/ch15s5",
"/lessons/uk-open-banking-payments-payment-initiation-consent-and-the-regulatory": "/lessons/ch91s5",
"/lessons/uk-payment-fraud-authorised-push-payment-scams-and-the-reimbursement-rules": "/lessons/ch91s7",
"/lessons/uk-standard-18-the-bacs-file-format-record-by-record": "/lessons/ch91s8",
"/lessons/unknown-payment-status-failed-beneficiary-credit-and-clearing-system-outage": "/lessons/ch41s5",
"/lessons/upi-architecture-in-depth-vpa-psp-apps-and-the-npci-switch": "/lessons/ch33s5",
"/lessons/upi-architecture-vpa-psp-banks-and-npci": "/lessons/ch9s2",
"/lessons/upi-mandate-and-autopay-requirements-from-a-ba-perspective": "/lessons/ch33s4",
"/lessons/user-stories-and-acceptance-criteria-for-payments-gherkin-in-practice": "/lessons/ch84s3",
"/lessons/user-stories-and-acceptance-criteria-for-the-migration": "/lessons/ch29s4",
"/lessons/using-ai-for-process-maps-and-flow-diagrams": "/lessons/ch97s3",
"/lessons/using-ai-to-draft-a-brd": "/lessons/ch97s1",
"/lessons/using-ai-to-generate-test-cases-and-uat-scenarios": "/lessons/ch97s4",
"/lessons/using-ai-to-write-user-stories-and-acceptance-criteria": "/lessons/ch97s2",
"/lessons/utc-offsets-and-timestamps-why-every-time-is-utc-with-offset": "/lessons/ch67s3",
"/lessons/validating-an-iban-by-hand-the-mod-97-check-worked-step-by-step": "/lessons/ch11s11",
"/lessons/validating-an-iso-20022-xml-file-schemas-errors-and-fixes": "/lessons/ch67s8",
"/lessons/validation-enrichment-and-the-processing-engine": "/lessons/ch25s3",
"/lessons/validation-screening-and-fraud-checks": "/lessons/ch4s2",
"/lessons/value-date-correction-camt-087-and-camt-027": "/lessons/ch71s7",
"/lessons/value-date-finality-and-irrevocability": "/lessons/ch1s6",
"/lessons/value-dates-and-booking-dates": "/lessons/ch70s3",
"/lessons/value-versus-non-value-messages": "/lessons/ch6s11",
"/lessons/variants-scheme-dialects-and-ba-delivery": "/lessons/ch104s12",
"/lessons/vendor-selection-and-management-choosing-and-controlling-a-payment-supplier": "/lessons/ch83s6",
"/lessons/verification-of-payee-and-fraud-information-exchange": "/lessons/ch65s6",
"/lessons/verification-of-payee-mandatory-from-october-2025-matching-outcomes-and": "/lessons/ch93s5",
"/lessons/visa-message-flow": "/lessons/ch31s2",
"/lessons/wallet-kyc-minimum-kyc-full-kyc-and-rbi-ppi-rules": "/lessons/ch32s3",
"/lessons/wallet-security-device-binding-pin-biometrics-and-tokenization": "/lessons/ch32s4",
"/lessons/wallet-transactions-load-pay-send-and-withdraw": "/lessons/ch32s2",
"/lessons/webhooks-and-event-delivery-signatures-retries-ordering-and-replay": "/lessons/ch80s7",
"/lessons/webhooks-and-event-driven-payments": "/lessons/ch26s6",
"/lessons/what-a-bank-does-and-what-a-central-bank-does": "/lessons/ch3s8",
"/lessons/what-a-cheque-is-and-why-cheques-still-exist": "/lessons/ch64s1",
"/lessons/what-a-clearing-and-settlement-mechanism-is-and-where-it-sits-between": "/lessons/ch88s1",
"/lessons/what-a-documentary-collection-is": "/lessons/ch51s1",
"/lessons/what-a-payment-gateway-does": "/lessons/ch30s1",
"/lessons/what-a-payment-hub-is-and-why-banks-build-one": "/lessons/ch25s1",
"/lessons/what-a-payment-product-manager-actually-does": "/lessons/ch45s1",
"/lessons/what-a-standby-letter-of-credit-is": "/lessons/ch49s1",
"/lessons/what-ai-can-do-well-in-payments": "/lessons/ch96s5",
"/lessons/what-ai-cannot-do-and-where-it-fails": "/lessons/ch96s6",
"/lessons/what-ai-machine-learning-and-generative-ai-actually-are": "/lessons/ch96s1",
"/lessons/what-an-epic-really-is-and-what-it-is-not": "/lessons/ch103s1",
"/lessons/what-banks-must-do-readiness-and-testing": "/lessons/ch8s5",
"/lessons/what-changes-for-banks-corporates-and-operations": "/lessons/ch6s7",
"/lessons/what-clearing-really-means": "/lessons/ch17s1",
"/lessons/what-correspondent-banking-is": "/lessons/ch13s1",
"/lessons/what-happens-after-the-customer-leaves": "/lessons/ch21s3",
"/lessons/what-happens-when-a-participant-fails-default-handling-and-loss-sharing": "/lessons/ch89s5",
"/lessons/what-is-real-and-what-is-hype": "/lessons/ch27s6",
"/lessons/what-iso-20022-is": "/lessons/ch6s1",
"/lessons/what-money-laundering-really-looks-like": "/lessons/ch24s1",
"/lessons/what-mt101-is-and-when-corporations-use-it": "/lessons/ch50s1",
"/lessons/what-open-banking-is-and-why-regulators-forced-it": "/lessons/ch65s1",
"/lessons/what-pacs-008-is-and-when-it-is-used": "/lessons/ch7s1",
"/lessons/what-real-time-really-means": "/lessons/ch46s1",
"/lessons/what-sepa-is-and-why-it-was-created": "/lessons/ch11s1",
"/lessons/what-settlement-means-after-clearing": "/lessons/ch18s1",
"/lessons/what-settlement-risk-really-is": "/lessons/ch20s1",
"/lessons/what-swift-is-and-what-it-is-not": "/lessons/ch54s1",
"/lessons/what-swift-mt-is-and-why-it-lasted-so-long": "/lessons/ch5s1",
"/lessons/what-this-means-for-a-payments-ba": "/lessons/ch27s7",
"/lessons/what-this-means-for-banks-bas-and-architects": "/lessons/ch55s6",
"/lessons/what-tips-is-and-how-it-fits-target-services": "/lessons/ch59s1",
"/lessons/what-to-never-let-ai-decide-alone": "/lessons/ch97s8",
"/lessons/when-a-cheque-bounces": "/lessons/ch64s5",
"/lessons/when-a-sanctions-hit-fires-the-step-by-step-workflow-from-alert-to": "/lessons/ch95s3",
"/lessons/when-it-is-used-and-how-banks-process-a-drawing": "/lessons/ch49s6",
"/lessons/when-to-use-each-method": "/lessons/ch14s5",
"/lessons/where-things-go-wrong": "/lessons/ch21s7",
"/lessons/who-runs-indian-payments-the-rbi-npci-and-the-ifsc": "/lessons/ch9s9",
"/lessons/why-banks-need-a-canonical-payment-model": "/lessons/ch38s1",
"/lessons/why-banks-need-correspondent-accounts": "/lessons/ch13s3",
"/lessons/why-card-payments-need-extra-protection": "/lessons/ch22s1",
"/lessons/why-cross-border-payments-fail": "/lessons/ch16s1",
"/lessons/why-indirect-participation-plays-no-direct-role-in-eur-settlement": "/lessons/ch57s4",
"/lessons/why-iso-20022-replaced-mt": "/lessons/ch6s2",
"/lessons/why-liquidity-is-the-lifeblood-of-settlement": "/lessons/ch19s1",
"/lessons/why-migration-was-needed-and-how-coexistence-ended": "/lessons/ch8s1",
"/lessons/why-netting-matters-for-risk-and-liquidity": "/lessons/ch17s7",
"/lessons/why-payment-testing-is-different": "/lessons/ch42s1",
"/lessons/why-reconciliation-is-the-last-line-of-defence": "/lessons/ch40s1",
"/lessons/why-reporting-messages-matter": "/lessons/ch52s1",
"/lessons/why-sanctions-exist": "/lessons/ch23s1",
"/lessons/why-there-are-two-methods": "/lessons/ch14s1",
"/lessons/why-this-foundation-matters-for-a-ba": "/lessons/ch1s7",
"/lessons/worked-example-a-corporation-sends-pain-001-through-a-relay-to-pay-eur": "/lessons/ch60s7",
"/lessons/worked-example-a-customer-pays-eur-240-through-a-pisp": "/lessons/ch65s7",
"/lessons/worked-example-a-eur-10-million-payment-through-t2-and-a-eur-5-000-instant": "/lessons/ch56s7",
"/lessons/worked-example-a-eur-180-000-machinery-export-and-a-eur-12-000-spare-parts": "/lessons/ch66s7",
"/lessons/worked-example-a-eur-2-000-instant-payment-and-a-eur-500-000-inbound": "/lessons/ch59s7",
"/lessons/worked-example-a-eur-250-000-documentary-collection-from-a-french-exporter": "/lessons/ch51s7",
"/lessons/worked-example-a-full-mt940-with-opening-balance-transactions-closing": "/lessons/ch52s7",
"/lessons/worked-example-a-rejected-usd-100-000-payment-traced-bank-by-bank": "/lessons/ch58s5",
"/lessons/worked-example-a-returned-eur-50-000-payment-with-a-partial-amount-and": "/lessons/ch58s6",
"/lessons/worked-example-and-exercise-a-bank-sends-10-000-payments-9-850-settled": "/lessons/ch40s7",
"/lessons/worked-example-cover-method-paris-to-madrid-in-usd": "/lessons/ch5s8",
"/lessons/worked-example-eur-89-99-monthly-utility-collection-end-to-end-and-how-to": "/lessons/ch62s7",
"/lessons/worked-example-follow-one-message-from-a-bank-in-paris-to-a-bank-in": "/lessons/ch54s7",
"/lessons/worked-example-serial-method-the-same-payment-in-three-mt103s": "/lessons/ch5s9",
"/lessons/worked-example-the-full-usd-367-574-90-payment-from-bnp-paribas-paris": "/lessons/ch53s7",
"/lessons/worked-example-the-same-eur-10-000-payment-as-pacs-008-under-cbpr-and-sepa": "/lessons/ch67s7",
"/lessons/worked-examples-what-the-beneficiary-actually-receives": "/lessons/ch15s2",
"/lessons/worklists-and-audit-trails-what-operators-see-and-what-auditors-need": "/lessons/ch79s3",
"/lessons/workshop-facilitation-running-a-payments-discovery-workshop": "/lessons/ch28s7",
"/lessons/writing-a-brd-and-a-functional-specification-for-a-payment-product": "/lessons/ch84s2",
"/lessons/writing-a-use-case-document-for-system-triggered-payments": "/lessons/ch34s4",
"/lessons/writing-jira-user-stories-for-payments": "/lessons/ch28s4",
"/lessons/writing-requirements-for-ai-systems": "/lessons/ch100s5",
"/lessons/writing-test-scenarios-for-happy-path-and-negative-path": "/lessons/ch42s3",
"/lessons/xml-structure-how-an-iso-20022-message-is-built": "/lessons/ch6s3",
"/lessons/your-learning-path-forward": "/lessons/ch35s7",
"/lessons/zelle-bank-owned-instant-person-to-person-payments": "/lessons/ch92s9",
"/lessons/zero-balancing-sweeping-every-account-to-zero-each-day": "/lessons/ch76s4"
};
const FREE_OPEN = new Set(["iso-swift-intro", "payment-lifecycle", "rejects", "investigation"]);
const FREE_SIGNIN = new Set(["payment-apis", "clearing-settlement", "correspondent-banking", "iso20022-vs-swift"]);
const PAID_DATA = new Set([
  "/assets/agendas.json",
  "/assets/lesson-mcqs.json",
  "/assets/lesson-search-index.json",
  "/assets/search-index.json",
  "/assets/search-index-compact.json",
  "/assets/search-index-lite.json",
  "/assets/book-catalogue.json",
  "/assets/career-vault-data.json",
  "/assets/situations-index.json",
]);

function redirectPrivate(location) {
  return new Response(null, { status: 302, headers: privateHeaders({ Location: location }) });
}

function jsonPrivate(data) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: privateHeaders({ "Content-Type": "application/json; charset=utf-8" }),
  });
}

async function filteredPaidData(context, entitlement, pathname) {
  if ((pathname === "/assets/career-vault-data.json" || pathname.startsWith("/assets/career-vault/")) && !canReadCareerVault(entitlement)) {
    return deniedResponse(entitlement, "career-vault");
  }
  if (pathname === "/assets/lesson-mcqs.json" && !hasAnyCourse(entitlement)) {
    return deniedResponse(entitlement, "mcqs");
  }
  if (pathname === "/assets/situations-index.json" &&
      !(entitlement.isAdmin || entitlement.owned.has("practice") ||
        entitlement.owned.has("integrated") || entitlement.owned.has("all-in-one"))) {
    return deniedResponse(entitlement, "situations");
  }
  const response = await context.next();
  if (!response.ok) return response;
  let data;
  try { data = await response.clone().json(); } catch (_) { return response; }

  if (pathname === "/assets/lesson-mcqs.json") {
    const out = {};
    for (const [lessonId, value] of Object.entries(data || {})) {
      if (canReadLesson(entitlement, lessonId)) out[lessonId] = value;
    }
    return jsonPrivate(out);
  }
  if (pathname === "/assets/agendas.json") {
    const lessons = {};
    for (const [lessonId, value] of Object.entries((data && data.lessons) || {})) {
      if (canReadLesson(entitlement, lessonId)) lessons[lessonId] = value;
    }
    const cases = (entitlement.isAdmin || entitlement.owned.has("practice") ||
      entitlement.owned.has("integrated") || entitlement.owned.has("all-in-one"))
      ? (data.cases || {}) : {};
    return jsonPrivate({ ...data, lessons, cases });
  }
  if (pathname.includes("search-index")) {
    const entries = ((data && data.entries) || []).map((entry) => {
      const lessonId = entry && entry.id;
      if (/^ch\d+s\d+$/.test(String(lessonId || "")) && !canReadLesson(entitlement, lessonId)) {
        const { text, ...safe } = entry;
        return safe;
      }
      if (entry && entry.type === "situation" &&
          !(entitlement.isAdmin || entitlement.owned.has("practice") ||
            entitlement.owned.has("integrated") || entitlement.owned.has("all-in-one"))) {
        const { text, ...safe } = entry;
        return safe;
      }
      return entry;
    });
    return jsonPrivate({ ...data, entries });
  }
  if (pathname === "/assets/book-catalogue.json") {
    const modules = {};
    for (const [chapterId, mod] of Object.entries((data && data.modules) || {})) {
      const firstLesson = Object.keys((mod && mod.lessons) || {})[0] || (chapterId + "s1");
      modules[chapterId] = canReadLesson(entitlement, firstLesson)
        ? mod
        : { ...mod, agenda: "" };
    }
    return jsonPrivate({ ...data, modules });
  }
  // Career Vault and situations were entitlement-checked above. Serve the
  // asset with private/noindex headers rather than its public cache headers.
  return new Response(response.body, {
    status: response.status,
    headers: privateHeaders({ "Content-Type": response.headers.get("Content-Type") || "application/json" }),
  });
}

// One streaming Range responder for lesson audio. Upstream ignores
// Range (200 full file), so forward Range first; on 206 stream it
// through, on 200 stream-slice without buffering the whole MP3
// (full-file arrayBuffer per seek stalled playback). Gating first.
function sliceStream(body, start, end) {
  const reader = body.getReader();
  let pos = 0;
  return new ReadableStream({
    async pull(controller) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) { controller.close(); return; }
        const chunkStart = pos; pos += value.byteLength;
        if (pos <= start) continue;
        const from = Math.max(0, start - chunkStart);
        const to = Math.min(value.byteLength, end + 1 - chunkStart);
        if (to > from) controller.enqueue(value.subarray(from, to));
        if (pos > end) { try { await reader.cancel(); } catch (e) {} controller.close(); return; }
        return;
      }
    },
    cancel() { return reader.cancel(); },
  });
}

const audioSizeCache = new Map();
async function audioTotal(context, kind, lessonId, upstream) {
  const cl = parseInt(upstream.headers.get("Content-Length") || "", 10);
  if (Number.isFinite(cl) && cl > 0) return cl;
  if (kind === "audio-voice" && AUDIO_SIZES[lessonId]) return AUDIO_SIZES[lessonId];
  const key = kind + "/" + lessonId;
  if (audioSizeCache.has(key)) return audioSizeCache.get(key);
  let total = 0;
  try {
    const headers = {};
    if (kind === "audio" && context.env && context.env.MEDIA_ORIGIN_SECRET) headers["X-Media-Origin-Secret"] = context.env.MEDIA_ORIGIN_SECRET;
    const url = kind === "audio"
      ? "https://paymentforge-audio.pages.dev/audio/" + lessonId + ".mp3"
      : "https://www.paymentstraininghub.com/audio-voice/" + lessonId + ".mp3";
    const head = kind === "audio-voice" && context.env && context.env.ASSETS
      ? await context.env.ASSETS.fetch(url, { method: "HEAD" })
      : await fetch(url, { method: "HEAD", headers });
    total = parseInt(head.headers.get("Content-Length") || "", 10) || 0;
  } catch (e) {}
  if (total > 0) audioSizeCache.set(key, total);
  return total;
}

function audioRangeResponse(request, upstream, total) {
  const etag = upstream.headers.get("ETag");
  const lastModified = upstream.headers.get("Last-Modified");
  const headers = privateHeaders({ "Content-Type": "audio/mpeg", "Accept-Ranges": "bytes" });
  if (etag) headers.ETag = etag;
  if (lastModified) headers["Last-Modified"] = lastModified;
  if (upstream.status === 206 && /\/\d+$/.test(upstream.headers.get("Content-Range") || "")) {
    headers["Content-Range"] = upstream.headers.get("Content-Range");
    const cl = upstream.headers.get("Content-Length"); if (cl) headers["Content-Length"] = cl;
    return new Response(request.method === "HEAD" ? null : upstream.body, { status: 206, headers });
  }
  const ifRange = request.headers.get("If-Range");
  const rangeOk = !ifRange || ifRange === etag || ifRange === lastModified;
  const m = rangeOk && /^bytes=(\d*)-(\d*)$/.exec((request.headers.get("Range") || "").trim());
  // Chrome rejects Content-Range total "*": only slice with a real
  // total (manifest/HEAD). Unknown total: stream full 200 instead.
  if (m && total > 0 && (m[1] !== "" || m[2] !== "")) {
    let start, end;
    if (m[1] === "") { const n = parseInt(m[2], 10); start = Math.max(0, total - n); end = total - 1; }
    else { start = parseInt(m[1], 10); end = m[2] === "" ? total - 1 : Math.min(parseInt(m[2], 10), total - 1); }
    if (start > end || start >= total) {
      if (upstream.body) upstream.body.cancel().catch(() => {});
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${total}` } });
    }
    return new Response(request.method === "HEAD" ? null : sliceStream(upstream.body, start, end), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": String(end - start + 1) },
    });
  }
  if (total > 0) headers["Content-Length"] = String(total);
  return new Response(request.method === "HEAD" ? null : upstream.body, { status: 200, headers });
}

async function paidGate(context, url) {
  const pathname = url.pathname.replace(/\/$/, "") || "/";
  const lesson = /^\/lessons\/(ch\d+s\d+)$/.exec(pathname);
  const audio = /^\/(audio|audio-voice)\/(ch\d+s\d+)\.mp3$/.exec(pathname);
  const freeLesson = /^\/free-lesson\/([a-z0-9-]+)$/.exec(pathname);
  const freeVideo = /^\/free-videos\/([a-z0-9-]+)\.mp4$/.exec(pathname);
  const isPaidData = PAID_DATA.has(pathname) || /^\/assets\/career-vault\/[a-z0-9-]+\.json$/.test(pathname);
  if (!lesson && !audio && !freeLesson && !freeVideo && !isPaidData) return null;

  if (freeLesson && FREE_OPEN.has(freeLesson[1])) return null;
  if (freeVideo && (FREE_OPEN.has(freeVideo[1]) || ["welcome", "trailer", "cta"].includes(freeVideo[1]))) return null;
  if (freeLesson && freeLesson[1] === "screening") return redirectPrivate("/free-lessons");

  const entitlement = await entitlementForRequest(context.request);

  if (freeLesson || freeVideo) {
    const slug = (freeLesson || freeVideo)[1];
    if (FREE_SIGNIN.has(slug) && !entitlement.signedIn) {
      if (freeVideo) return deniedResponse(entitlement, "free-lesson");
      return redirectPrivate("/signin?next=" + encodeURIComponent(pathname));
    }
    if (!FREE_OPEN.has(slug) && !FREE_SIGNIN.has(slug) && freeLesson) {
      return redirectPrivate("/free-lessons");
    }
    return null;
  }

  if (isPaidData) return filteredPaidData(context, entitlement, pathname);

  const lessonId = (lesson || audio)[lesson ? 1 : 2];
  // Audio follows free-media rules; the lesson page itself stays paid-gated.
  if (audio ? canPlayMedia(entitlement, lessonId) : canReadLesson(entitlement, lessonId)) {
    if (audio) {
      // Forward Range/If-Range upstream; stream-slice if ignored.
      // No edge-cache clone, no full-file buffering. Gating above first.
      const fwd = {};
      const range = context.request.headers.get("Range"); if (range) fwd.Range = range;
      const ifRange = context.request.headers.get("If-Range"); if (ifRange) fwd["If-Range"] = ifRange;
      let fetched;
      if (audio[1] === "audio") {
        if (context.env && context.env.MEDIA_ORIGIN_SECRET) fwd["X-Media-Origin-Secret"] = context.env.MEDIA_ORIGIN_SECRET;
        fetched = await fetch("https://paymentforge-audio.pages.dev/audio/" + lessonId + ".mp3", { headers: fwd });
      } else {
        // Static handler answers Range with a bogus 206/full body; fetch plain and slice.
        fetched = await context.next();
      }
      if (!fetched.ok && fetched.status !== 206) {
        return new Response("Audio not found", { status: fetched.status === 404 ? 404 : 502, headers: privateHeaders({ "Content-Type": "text/plain" }) });
      }
      return audioRangeResponse(context.request, fetched, await audioTotal(context, audio[1], lessonId, fetched));
    }
    const response = await context.next();
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(privateHeaders())) headers.set(name, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }

  if (audio) return deniedResponse(entitlement, "media");
  if (!entitlement.signedIn) {
    return redirectPrivate("/signin?next=" + encodeURIComponent(pathname));
  }
  return redirectPrivate("/pricing");
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();
  const duplicateHost = DUPLICATE_HOSTS.has(host);
  if (duplicateHost) {
    url.hostname = "www.paymentstraininghub.com";
    url.protocol = "https:";
    url.port = "";
  }
  // Legacy Continue bug: /lessons/%7B%22url%22%3A%22%2Flessons%2Fch3s4%22...%7D
  // (saved-progress object used as href) -> the lesson inside it.
  if (url.pathname.startsWith("/lessons/%7B") || url.pathname.startsWith("/lessons/{")) {
    try {
      const legacy = JSON.parse(decodeURIComponent(url.pathname.slice("/lessons/".length)));
      if (legacy && typeof legacy.url === "string" && /^\/lessons\/ch\d+s\d+$/.test(legacy.url)) {
        url.pathname = legacy.url;
        url.search = "";
        return Response.redirect(url.toString(), 301);
      }
    } catch (e) { /* fall through to 404 */ }
  }
  // Canonical clean URLs: /lessons/ch64s1.html -> /lessons/ch64s1 (GSC showed
  // .html duplicates splitting impressions). Query preserved.
  let pathChanged = false;
  if (url.pathname.endsWith(".html")) {
    url.pathname = url.pathname === "/index.html"
      ? "/"
      : url.pathname.replace(/\.html$/, "").replace(/\/index$/, "/");
    pathChanged = true;
  }
  // Descriptive lesson alias -> canonical lesson, in the same single hop
  // as any host/.html canonicalisation above.
  const aliasPath = url.pathname.length > 1 && url.pathname.endsWith("/")
    ? url.pathname.slice(0, -1)
    : url.pathname;
  const aliasTarget = LESSON_ALIASES[aliasPath];
  if (aliasTarget) {
    url.pathname = aliasTarget;
    return Response.redirect(url.toString(), 301);
  }
  if (duplicateHost || pathChanged) {
    return Response.redirect(url.toString(), 301);
  }
  const gated = await paidGate(context, url);
  if (gated) return gated;
  const response = await context.next();
  const headers = new Headers(response.headers);
  let headersChanged = false;
  if (host.endsWith(".pages.dev")) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
    headersChanged = true;
  }
  // Versioned static assets are immutable: HTML carries ?v=<cache burst>,
  // so a new release is a new URL. Unversioned assets keep _headers rules.
  // Paid media/audio never reaches here (paidGate returns private no-store).
  if (response.status === 200 && url.pathname.startsWith("/assets/") &&
      url.searchParams.has("v") &&
      /\.(?:js|css|woff2|woff|ttf|otf|png|jpe?g|webp|svg|gif|ico)$/i.test(url.pathname)) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    headersChanged = true;
  } else if ((headers.get("content-type") || "").includes("text/html")) {
    headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    headersChanged = true;
  }
  if (!headersChanged) return response;
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
