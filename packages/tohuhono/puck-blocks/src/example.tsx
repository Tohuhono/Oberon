import { defineOberonComponent, tailwindClassField } from "@oberoncms/core"
import type { OberonClientConfig } from "@oberoncms/core"

import { Container } from "./blocks/container"
import { Welcome } from "./blocks/welcome"
import {
  CardsActivityGoal,
  CardsCalendar,
  CardsChat,
  CardsCookieSettings,
  CardsCreateAccount,
  CardsDataTable,
  CardsMetric,
  CardsPaymentMethod,
  CardsReportIssue,
  CardsShare,
  CardsStats,
  CardsTeamMembers,
} from "./dynamic/cards"
import { Dashboard } from "./dynamic/dashboard"

const cards = {
  "Activity Goal": {
    render: () => <CardsActivityGoal />,
  },
  Calendar: {
    render: () => <CardsCalendar />,
  },
  Chat: {
    render: () => <CardsChat />,
  },
  "Cookie Settings": {
    render: () => <CardsCookieSettings />,
  },
  "Create Account": {
    render: () => <CardsCreateAccount />,
  },
  "Data Table": {
    render: () => <CardsDataTable />,
  },
  Metric: {
    render: () => <CardsMetric />,
  },
  "Payment Method": {
    render: () => <CardsPaymentMethod />,
  },
  "Report Issue": {
    render: () => <CardsReportIssue />,
  },
  Share: {
    render: () => <CardsShare />,
  },
  Stats: {
    render: () => <CardsStats />,
  },
  "Team Members": {
    render: () => <CardsTeamMembers />,
  },
}

const Text = defineOberonComponent({
  fields: {
    text: {
      type: "textarea",
      contentEditable: true,
    },
    className: tailwindClassField(),
  },
  defaultProps: {
    className: "prose dark:prose-invert lg:prose-lg p-2",
  },
  render: ({ text, className }) => <div className={className}>{text}</div>,
})

export function withExamples(config: Partial<OberonClientConfig>) {
  return {
    version: 1,
    ...config,
    categories: {
      other: { title: "Examples", defaultExpanded: true },
      ...config.categories,
      cards: {
        title: "Cards",
        defaultExpanded: false,
        components: Object.keys(cards),
      },
    },
    components: {
      ...config.components,
      Welcome,
      Container,
      Text: {
        ...Text,
        transforms: [(props: Record<string, unknown>) => props],
      },
      Dashboard: {
        render: () => <Dashboard />,
      },
      ...cards,
    },
  } satisfies OberonClientConfig
}
