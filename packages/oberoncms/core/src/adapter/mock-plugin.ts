import {
  NotImplementedError,
  type OberonComponentMeta,
  type OberonComponentRecord,
  type OberonPlugin,
  type OberonPublishedComponent,
  type OberonRevision,
} from "../lib/dtd"
import { getInitialData } from "./get-initial-data"

const mockUser = {
  id: "test-id",
  email: "test@tohuhono.com",
  role: "admin" as const,
}

const mockSite = {
  version: 1,
  components: {},
  updatedAt: new Date(),
  updatedBy: "test@tohuhono.com",
}

const initial = getInitialData()
const mockRevisionId = "01900000-0000-7000-8000-000000000001"
const mockPageRoute = { path: initial.path, componentKey: initial.key }

const mockComponent: OberonComponentRecord = {
  key: initial.key,
  type: initial.type,
  latestRevisionId: mockRevisionId,
  publishedRevisionId: mockRevisionId,
  publishedData: initial.data,
  updatedAt: initial.updatedAt,
  updatedBy: initial.updatedBy,
  publishedAt: initial.updatedAt,
  publishedBy: initial.updatedBy,
}

const mockPublishedComponent: OberonPublishedComponent = {
  key: initial.key,
  type: initial.type,
  publishedRevisionId: mockRevisionId,
  publishedData: initial.data,
  publishedAt: initial.updatedAt,
  publishedBy: initial.updatedBy,
}

const mockRevision: OberonRevision = {
  componentKey: initial.key,
  revisionId: mockRevisionId,
  data: initial.data,
  createdAt: initial.updatedAt,
  createdBy: initial.updatedBy,
}

const mockPageMeta: OberonComponentMeta = {
  key: initial.key,
  type: initial.type,
  latestRevisionId: mockRevisionId,
  publishedRevisionId: mockRevisionId,
  updatedAt: initial.updatedAt,
  updatedBy: initial.updatedBy,
  publishedAt: initial.updatedAt,
  publishedBy: initial.updatedBy,
}

function notAvailable(): never {
  throw new NotImplementedError("This action is not available in the demo")
}

export const mockPlugin: OberonPlugin = () => ({
  name: "mock-plugin",
  adapter: {
    getPageByPath:
      () =>
      async ({ path }) =>
        path === mockPageRoute.path ? mockPageRoute : null,
    listPages: () => async () => [mockPageRoute],
    renamePage: () => notAvailable,
    createComponent: () => notAvailable,
    getComponent:
      () =>
      async ({ key }) =>
        key === mockComponent.key ? mockComponent : null,
    getPublishedComponent:
      () =>
      async ({ key }) =>
        key === mockPublishedComponent.key ? mockPublishedComponent : null,
    listComponents: () => async (type) =>
      !type || type === mockComponent.type ? [mockPageMeta] : [],
    saveRevision: () => notAvailable,
    publishComponent: () => notAvailable,
    unpublishComponent: () => notAvailable,
    deleteComponent: () => notAvailable,
    getRevision:
      () =>
      async ({ componentKey, revisionId }) =>
        componentKey === mockRevision.componentKey && revisionId === mockRevision.revisionId
          ? mockRevision
          : null,
    listRevisions:
      () =>
      async ({ componentKey }) =>
        componentKey === mockRevision.componentKey
          ? [
              {
                componentKey: mockRevision.componentKey,
                revisionId: mockRevision.revisionId,
                createdAt: mockRevision.createdAt,
                createdBy: mockRevision.createdBy,
              },
            ]
          : [],
    createRelease: () => notAvailable,
    getRelease: () => async () => null,
    listReleases: () => async () => [],
    updateRelease: () => notAvailable,
    deleteRelease: () => notAvailable,
    publishRelease: () => notAvailable,
    addImage: () => notAvailable,
    addUser: () => async () => mockUser,
    changeRole: () => notAvailable,
    deleteImage: () => notAvailable,
    deleteKV: () => notAvailable,
    deleteUser: () => notAvailable,
    getAllImages: () => async () => [],
    getAllUsers: () => async () => [mockUser],
    getCurrentUser: () => async () => mockUser,
    getKV: () => notAvailable,
    getSite: () => async () => mockSite,
    hasPermission: () => () => true,
    putKV: () => notAvailable,
    updateSite: () => notAvailable,
    signIn: () => notAvailable,
    signOut: () => async () => {},
  },
})
