import type {
  ComponentConfig,
  Config,
  Data,
  DefaultComponentProps,
  DefaultComponents,
  FieldTransforms,
  SlotComponent,
} from "@puckeditor/core"
import type { ImageTransform } from "@tohuhono/ui/image"
import type { StreamResponseChunk } from "@tohuhono/utils"
import type { BetterAuthOptions } from "better-auth/minimal"
import type { ComponentType as ReactComponentType, PropsWithChildren, ReactNode } from "react"
import { z } from "zod"

// Compatible with Nextjs
type OberonRoute = string & {}

export class OberonError extends Error {}

export class ResponseError extends Error {}

export class PermissionError extends ResponseError {}

export class NotImplementedError extends ResponseError {}

// TODO fix types
// oxlint-disable-next-line @typescript/no-explicit-any
type Transforms = Array<(props: any) => any>

export type PageData = Data<
  DefaultComponents,
  {
    title?: string
    exposures?: SharedExposure[]
  }
>

export type OberonClientConfig<Components extends DefaultComponents = DefaultComponents> = Config<{
  components: Components
}> & {
  version: 1
  fieldTransforms?: FieldTransforms<Config>
  components: Record<
    string,
    {
      transforms?: Transforms
    }
  >
}

export type OberonConfig = {
  client: OberonClientConfig
  plugins: OberonPlugin[]
}

export function defineConfig(config: OberonConfig): OberonConfig {
  return config
}

export type OberonComponent<Props extends DefaultComponentProps = DefaultComponentProps> =
  ComponentConfig<{
    props: Props
  }>

type OberonFieldMap = Record<string, { type: string }>

type InferOberonFieldProp<FieldConfig> = FieldConfig extends { type: "slot" }
  ? SlotComponent
  : FieldConfig extends { type: "richtext" }
    ? ReactNode
    : FieldConfig extends { type: "textarea"; contentEditable: true }
      ? ReactNode
      : FieldConfig extends { type: "text" | "textarea" }
        ? string
        : FieldConfig extends { type: "number" }
          ? number
          : FieldConfig extends {
                type: "custom"
                render: (props: infer Props) => unknown
              }
            ? Props extends { value: infer Value }
              ? Exclude<Value, undefined>
              : unknown
            : unknown

type InferOberonRequiredFieldKeys<FieldMap extends OberonFieldMap> = {
  [Key in keyof FieldMap]: FieldMap[Key] extends { type: "slot" } ? Key : never
}[keyof FieldMap]

type InferOberonOptionalFieldKeys<FieldMap extends OberonFieldMap> = Exclude<
  keyof FieldMap,
  InferOberonRequiredFieldKeys<FieldMap>
>

type InferOberonFieldProps<FieldMap extends OberonFieldMap> = {
  [Key in InferOberonRequiredFieldKeys<FieldMap>]: InferOberonFieldProp<FieldMap[Key]>
} & {
  [Key in InferOberonOptionalFieldKeys<FieldMap>]?: InferOberonFieldProp<FieldMap[Key]>
}

type DefineOberonComponentConfig<
  Props extends DefaultComponentProps,
  FieldMap extends OberonFieldMap,
> = Omit<OberonComponent<Props>, "fields"> & {
  fields?: FieldMap & NonNullable<OberonComponent<Props>["fields"]>
}

export function defineOberonComponent<const FieldMap extends OberonFieldMap>(
  config: DefineOberonComponentConfig<InferOberonFieldProps<FieldMap>, FieldMap>,
): OberonComponent<InferOberonFieldProps<FieldMap>>

export function defineOberonComponent<
  Props extends DefaultComponentProps,
  const FieldMap extends OberonFieldMap = {},
>(config: DefineOberonComponentConfig<Props, FieldMap>): OberonComponent<Props>

export function defineOberonComponent(
  config: DefineOberonComponentConfig<DefaultComponentProps, OberonFieldMap>,
): OberonComponent<DefaultComponentProps> {
  return config
}

export const clientActions = [
  "edit",
  "preview",
  "users",
  "images",
  "pages",
  "library",
  "releases",
  "site",
  "login",
] as const
export const actionPaths = clientActions.map((action) => ({
  path: [action],
}))
export type ClientAction = (typeof clientActions)[number]

export type AdapterActionGroup =
  | "all"
  | "users"
  | "images"
  | "pages"
  | "components"
  | "releases"
  | "site"
export type AdapterPermission = "unauthenticated" | "read" | "write"
export type OberonRole = "user" | "admin" | "unauthenticated" | (string & {})

export const CanSchema = z.object({
  action: z.enum(["all", "users", "images", "pages", "components", "releases", "site"]),
  permission: z.enum(["unauthenticated", "read", "write"]).optional(),
})

export type OberonPermissions = Record<
  OberonRole,
  Partial<Record<AdapterActionGroup, AdapterPermission>>
>

export const INITIAL_DATA = {
  content: [],
  root: { props: { title: "" } },
} satisfies Data

export type MaybeOptimistic<T> = T & {
  pending?: boolean
}

export const JsonValueSchema = z.json()

export type JsonValue = z.infer<typeof JsonValueSchema>

/*
 * Components
 */
export const PuckDataSchema: z.ZodType<PageData> = z.looseObject({
  content: z.array(z.custom<Data["content"][number]>()),
  root: z.looseObject({}),
})

export const SharedExposureSchema = z.object({
  key: z.string().min(1),
  nodeId: z.string().min(1),
  prop: z.string().min(1),
  label: z.string().trim().min(1),
})

export type SharedExposure = z.infer<typeof SharedExposureSchema>

export type SharedComponentLibrary = Record<string, PageData>

export const SharedKeySchema = z
  .string()
  .regex(/^\/_shared\/[0-9a-zA-Z_-]+$/u, "Shared component key must start with /_shared/")

export const PagePathSchema = z
  .string()
  .regex(/^[0-9a-zA-Z_./-]+$/u, "Valid characters: 0-9 a-z A-Z -_./")
  .regex(/^(\/|\/[^/]+(\/[^/]+)*)$/u, "Route segments cannot be empty")
  .refine(
    (key) => key !== "/_shared" && !key.startsWith("/_shared/"),
    "Page path cannot start with /_shared",
  )

export const ComponentTypeSchema = z.enum(["page", "shared"])
export type ComponentType = z.infer<typeof ComponentTypeSchema>

export const ComponentKeySchema = z.string().min(1, "Component key cannot be empty")
export const RevisionIdSchema = z.string().min(1, "Revision id cannot be empty")
export const ReleaseIdSchema = z.string().min(1, "Release id cannot be empty")

export const CMS_RPC_PATH = "/cms/api/rpc"

export const AddPageSchema = z.strictObject({ path: PagePathSchema })

export const PageMappingSchema = z.object({
  path: PagePathSchema,
  componentKey: ComponentKeySchema,
})

export type OberonPageMapping = z.infer<typeof PageMappingSchema>

export const RenamePageSchema = z.object({
  oldPath: PagePathSchema,
  newPath: PagePathSchema,
})

export const ComponentRecordSchema = z.object({
  key: ComponentKeySchema,
  type: ComponentTypeSchema,
  latestRevisionId: RevisionIdSchema,
  publishedRevisionId: RevisionIdSchema.nullable(),
  publishedData: PuckDataSchema.nullable(),
  updatedAt: z.date(),
  updatedBy: z.string(),
  publishedAt: z.date().nullable(),
  publishedBy: z.string().nullable(),
})

export const PublishedComponentSchema = z.object({
  key: ComponentKeySchema,
  type: ComponentTypeSchema,
  publishedRevisionId: RevisionIdSchema,
  publishedData: PuckDataSchema,
  publishedAt: z.date(),
  publishedBy: z.string(),
})

export const AddComponentSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("page"),
    path: PagePathSchema,
    data: PuckDataSchema.optional(),
  }),
  z.object({
    type: z.literal("shared"),
    key: SharedKeySchema,
    data: PuckDataSchema,
  }),
])

export const GetComponentSchema = z.object({ key: ComponentKeySchema })

export const DeleteComponentSchema = GetComponentSchema

export const SaveRevisionSchema = z.object({
  componentKey: ComponentKeySchema,
  data: PuckDataSchema,
})

export const PublishComponentSchema = z.object({
  key: ComponentKeySchema,
  revisionId: RevisionIdSchema.optional(),
  data: PuckDataSchema.optional(),
})

export const UnpublishComponentSchema = z.object({
  key: ComponentKeySchema,
})

export const GetRevisionSchema = z.object({
  componentKey: ComponentKeySchema,
  revisionId: RevisionIdSchema,
})

export const ListRevisionsSchema = z.object({
  componentKey: ComponentKeySchema,
})

export const RestoreRevisionSchema = z.object({
  componentKey: ComponentKeySchema,
  revisionId: RevisionIdSchema,
})

export const ComponentMetaSchema = z.object({
  key: ComponentKeySchema,
  type: ComponentTypeSchema,
  latestRevisionId: RevisionIdSchema,
  publishedRevisionId: RevisionIdSchema.nullable(),
  updatedAt: z.date(),
  updatedBy: z.string(),
  publishedAt: z.date().nullable(),
  publishedBy: z.string().nullable(),
})

export const RevisionSchema = z.object({
  componentKey: ComponentKeySchema,
  revisionId: RevisionIdSchema,
  data: PuckDataSchema,
  createdAt: z.date(),
  createdBy: z.string(),
})

export const RevisionMetaSchema = RevisionSchema.omit({ data: true })

export const ReleasePublicationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("publish"),
    revisionId: RevisionIdSchema,
  }),
  z.object({
    action: z.literal("unpublish"),
  }),
])

export const ReleaseEntrySchema = z.object({
  publication: ReleasePublicationSchema.optional(),
  path: PagePathSchema.optional(),
})

export const ReleaseStatusSchema = z.enum(["open", "published"])

export const ReleaseSchema = z.object({
  id: ReleaseIdSchema,
  title: z.string().trim().min(1, "Release title cannot be empty"),
  status: ReleaseStatusSchema,
  previewSecret: z.string().nullable(),
  entries: z.record(ComponentKeySchema, ReleaseEntrySchema),
  createdAt: z.date(),
  createdBy: z.string(),
  updatedAt: z.date(),
  updatedBy: z.string(),
  publishedAt: z.date().nullable(),
  publishedBy: z.string().nullable(),
})

export const CreateReleaseSchema = z.object({
  title: z.string().trim().min(1, "Release title cannot be empty"),
})

export const GetReleaseSchema = z.object({
  id: ReleaseIdSchema,
})

export const UpdateReleaseSchema = z.object({
  id: ReleaseIdSchema,
  title: z.string().trim().min(1, "Release title cannot be empty").optional(),
  entries: z.record(ComponentKeySchema, ReleaseEntrySchema).optional(),
})

export const DeleteReleaseSchema = GetReleaseSchema
export const PublishReleaseSchema = GetReleaseSchema

export type OberonComponentRecord = z.infer<typeof ComponentRecordSchema>
export type OberonPublishedComponent = z.infer<typeof PublishedComponentSchema>
export type OberonComponentMeta = MaybeOptimistic<z.infer<typeof ComponentMetaSchema>>
export type OberonRevision = z.infer<typeof RevisionSchema>
export type OberonRevisionMeta = z.infer<typeof RevisionMetaSchema>
export type OberonReleaseEntry = z.infer<typeof ReleaseEntrySchema>
export type OberonReleaseStatus = z.infer<typeof ReleaseStatusSchema>
export type OberonRelease = MaybeOptimistic<z.infer<typeof ReleaseSchema>>

export type PublishedReleaseResult = {
  release: OberonRelease
  publishedComponents: Array<{ key: string; type: ComponentType; data: PageData }>
  unpublishedComponents: Array<{ key: string; type: ComponentType }>
  renamedPages: Array<{ componentKey: string; oldPath: string; newPath: string }>
}

export type OberonSharedComponentRecord = OberonComponentRecord & {
  type: "shared"
  data: PageData
}

export type OberonEditorComponent = OberonComponentRecord & {
  data: PageData
  revisionId: string
  path?: string
}

// Cannot infer from zod because we need nextjs to understand Page paths are valid Routes.
export type OberonPageMeta = MaybeOptimistic<
  z.infer<typeof ComponentMetaSchema> & {
    path: OberonRoute
    type: "page"
  }
>

/*
 * Images
 */

export const ImageSchema = z.object({
  key: z.string(),
  url: z.string(),
  size: z.number(),
  width: z.number().gt(0),
  height: z.number().gt(0),
  alt: z.string(),
  updatedAt: z.date(),
  updatedBy: z.string(),
})

export const AddImageSchema = ImageSchema

export const DeleteImageSchema = ImageSchema.pick({ key: true })

export type OberonImage = MaybeOptimistic<z.infer<typeof ImageSchema>>

/*
 * Users
 */
export const UserSchema = z.object({
  id: z.string(),
  email: z.email(),
  role: z.union([z.literal("user"), z.literal("admin"), z.string()]),
})

export const AddUserSchema = UserSchema.pick({ email: true, role: true })
export const ChangeRoleSchema = UserSchema.pick({ id: true, role: true })
export const DeleteUserSchema = UserSchema.pick({ id: true })

export type OberonUser = MaybeOptimistic<z.infer<typeof UserSchema>> & {
  role: "user" | "admin" | (string & {})
}

export const roles: OberonRole[] = ["user", "admin"] as const

export const SignInSchema = z.object({ email: z.email() })

/*
 * Site
 */
type TransformStatus = "error" | "success"

export type TransformResult = {
  type: "transform"
  key: string
  status: "success" | "error"
}

export type MigrationResult = {
  type: "summary"
  total: number
} & {
  [key in TransformStatus]: string[]
}

export type TransformVersions = Record<string, number>

export type PluginVersion = Pick<ReturnType<OberonPlugin>, "name" | "version" | "disabled">

export type OberonSiteConfig = MaybeOptimistic<{
  version: string
  plugins: PluginVersion[]
  components: TransformVersions
  pendingMigrations: string[] | false
}>

export const SiteSchema = z.object({
  version: z.number(),
  components: z.record(z.string(), z.number()),
  updatedAt: z.date(),
  updatedBy: z.string(),
})

export type OberonSite = z.infer<typeof SiteSchema>

/*
 * Adapter
 */

export type OberonAuthAdapter = {
  getCurrentUser: () => Promise<OberonUser | null>
  hasPermission: (props: {
    user?: OberonUser | null
    action: AdapterActionGroup
    permission: AdapterPermission
  }) => boolean
  signIn: (data: { email: string }) => Promise<void>
  signOut: () => Promise<void>
  getAuthPlugins: () => NonNullable<BetterAuthOptions["plugins"]>
}

export type OberonRoutingAdapter = {
  redirect: (data: { href: string }) => never
  notFound: () => never
  getRequestHeaders: () => Promise<Headers>
  getPreview: () => Promise<string | null>
  setPreview: (releaseId: string | null) => Promise<void>
}

export type OberonDatabaseAdapter = {
  getAuthDatabase: () => BetterAuthOptions["database"]
  getPageByPath: (data: { path: string }) => Promise<OberonPageMapping | null>
  listPages: () => Promise<OberonPageMapping[]>
  renamePage: (data: z.infer<typeof RenamePageSchema>) => Promise<OberonPageMapping>
  createComponent: (data: {
    key: string
    type: ComponentType
    revisionId: string
    data: PageData
    path?: string
    publish?: boolean
    createdAt: Date
    createdBy: string
  }) => Promise<OberonComponentRecord>
  getComponent: (data: z.infer<typeof GetComponentSchema>) => Promise<OberonComponentRecord | null>
  getPublishedComponent: (
    data: z.infer<typeof GetComponentSchema>,
  ) => Promise<OberonPublishedComponent | null>
  listComponents: (type?: ComponentType) => Promise<OberonComponentMeta[]>
  saveRevision: (data: {
    componentKey: string
    revisionId: string
    data: PageData
    createdAt: Date
    createdBy: string
  }) => Promise<OberonRevision>
  publishComponent: (data: {
    key: string
    revisionId: string
    publishedAt: Date
    publishedBy: string
  }) => Promise<OberonPublishedComponent>
  unpublishComponent: (data: { key: string; updatedAt: Date; updatedBy: string }) => Promise<void>
  deleteComponent: (data: z.infer<typeof DeleteComponentSchema>) => Promise<void>
  getRevision: (data: z.infer<typeof GetRevisionSchema>) => Promise<OberonRevision | null>
  listRevisions: (data: z.infer<typeof ListRevisionsSchema>) => Promise<OberonRevisionMeta[]>
  createRelease: (release: OberonRelease) => Promise<OberonRelease>
  getRelease: (data: z.infer<typeof GetReleaseSchema>) => Promise<OberonRelease | null>
  listReleases: () => Promise<OberonRelease[]>
  updateRelease: (data: {
    id: string
    title?: string
    entries?: Record<string, OberonReleaseEntry>
    updatedAt: Date
    updatedBy: string
  }) => Promise<OberonRelease>
  deleteRelease: (data: z.infer<typeof DeleteReleaseSchema>) => Promise<void>
  publishRelease: (data: {
    id: string
    publishedAt: Date
    publishedBy: string
  }) => Promise<PublishedReleaseResult>
  addImage: (data: z.infer<typeof ImageSchema>) => Promise<void>
  // TODO uploadthing
  deleteImage: (data: z.infer<typeof DeleteImageSchema>) => Promise<void>
  deleteKV: (data: { namespace: string; key: string }) => Promise<void>
  getAllImages: () => Promise<OberonImage[]>
  getKV: (data: { namespace: string; key: string }) => Promise<JsonValue | null>
  getSite: () => Promise<OberonSite | undefined>
  putKV: (data: { namespace: string; key: string; value: JsonValue }) => Promise<void>
  updateSite: (data: z.infer<typeof SiteSchema>) => Promise<void>
  addUser: (data: z.infer<typeof AddUserSchema>) => Promise<OberonUser>
  deleteUser: (data: z.infer<typeof DeleteUserSchema>) => Promise<void>
  changeRole: (data: z.infer<typeof ChangeRoleSchema>) => Promise<void>
  getAllUsers: () => Promise<OberonUser[]>
}

export type OberonSendAdapter = {
  sendVerificationRequest: (props: { email: string; token: string; url: string }) => Promise<void>
}

export type OberonPluginAdapter = OberonDatabaseAdapter &
  OberonAuthAdapter &
  OberonSendAdapter &
  OberonRoutingAdapter

export type OberonMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

export type OberonHandler = {
  [key in OberonMethod]?: (req: Request) => Promise<Response> | Response
}

export type OberonAdapter = OberonPluginAdapter & {
  can: (data: z.infer<typeof CanSchema>) => Promise<boolean>
  handleRequest: (
    request: Request,
    context: { method: OberonMethod; path?: string[] | string },
  ) => Promise<Response>
  will: (data: { action: AdapterActionGroup; permission: AdapterPermission }) => Promise<void>
  whoWill: (data: {
    action: AdapterActionGroup
    permission: AdapterPermission
  }) => Promise<OberonUser>
  getAllPaths: () => Promise<Array<{ path: string[] }>>
  getConfig: () => Promise<OberonSiteConfig>
  migrateData: (user: OberonUser) => Promise<StreamResponseChunk<TransformResult | MigrationResult>>
  restoreRevision: (data: {
    componentKey: string
    revisionId: string
    createdBy: string
  }) => Promise<OberonRevision>
}

export type OberonPluginPhase = "bootstrap" | "runtime"

export type OberonPluginAdapterHook<Key extends keyof OberonPluginAdapter> = (context: {
  getAdapter: () => Omit<OberonAdapter, Key>
  next: OberonPluginAdapter[Key]
}) => OberonPluginAdapter[Key]

type AdapterHooks<T extends Partial<OberonPluginAdapter>> = {
  [Key in keyof T & keyof OberonPluginAdapter]: OberonPluginAdapterHook<Key>
}

export type OberonDatabaseHooks = AdapterHooks<OberonDatabaseAdapter>
export type OberonAuthHooks = AdapterHooks<OberonAuthAdapter>
export type OberonRoutingHooks = AdapterHooks<OberonRoutingAdapter>
export type OberonSendHooks = AdapterHooks<OberonSendAdapter>

export type OberonPluginAdapterHooks = {
  [
    Key in keyof (OberonDatabaseHooks & OberonAuthHooks & OberonRoutingHooks & OberonSendHooks)
  ]?: OberonPluginAdapterHook<Key>
}

type OberonPluginContext = {
  getAdapter: () => OberonAdapter
  phase: OberonPluginPhase
}

type OberonPluginBase = {
  name: string
  version?: string
  disabled?: boolean
  handlers?: Record<string, (adapter: OberonAdapter) => OberonHandler>
  bootstrap?: () => Promise<void>
  renderProvider?: ReactComponentType<PropsWithChildren>
}

export type OberonDatabasePlugin = (context: OberonPluginContext) => OberonPluginBase & {
  adapter: OberonDatabaseHooks & OberonPluginAdapterHooks
}

export type OberonSendPlugin = (context: OberonPluginContext) => OberonPluginBase & {
  adapter: OberonSendHooks & OberonPluginAdapterHooks
}

export type OberonPlugin = (context: OberonPluginContext) => OberonPluginBase & {
  adapter?: OberonPluginAdapterHooks
}

export type OberonResponse<T = unknown> = Promise<
  | {
      status: "success"
      result: T
      message?: string
    }
  | {
      status: "error"
      message: string
    }
>

export const GetAllImagesSchema = z.undefined()
export const ListComponentsSchema = z.object({ type: ComponentTypeSchema })
export const ListReleasesSchema = z.undefined()
export const GetAllPathsSchema = z.undefined()
export const GetAllUsersSchema = z.undefined()
export const GetConfigSchema = z.undefined()
export const MigrateDataSchema = z.undefined()
export const SignOutSchema = z.undefined()

export const ResolvePathSchema = z.object({ path: z.string() })

export type OberonServerActions = {
  resolvePath: (
    data: z.infer<typeof ResolvePathSchema>,
  ) => Promise<{ path: string; data: PageData }>
  addComponent: (
    component: z.infer<typeof AddComponentSchema>,
  ) => OberonResponse<OberonComponentRecord>
  addImage: (data: OberonImage) => OberonResponse<OberonImage[]>
  addUser: (data: z.infer<typeof AddUserSchema>) => OberonResponse<OberonUser | null>
  deleteComponent: (data: z.infer<typeof DeleteComponentSchema>) => OberonResponse<void>
  deleteImage: (data: z.infer<typeof DeleteImageSchema>) => OberonResponse<void>
  deleteUser: (
    data: z.infer<typeof DeleteUserSchema>,
  ) => OberonResponse<Pick<OberonUser, "id"> | null>
  can: (data: z.infer<typeof CanSchema>) => OberonResponse<boolean>
  changeRole: (
    data: z.infer<typeof ChangeRoleSchema>,
  ) => OberonResponse<Pick<OberonUser, "role" | "id"> | null>
  getAllImages: (data?: z.infer<typeof GetAllImagesSchema>) => OberonResponse<OberonImage[]>
  listComponents: (
    data: z.infer<typeof ListComponentsSchema>,
  ) => OberonResponse<OberonComponentMeta[]>
  getAllPaths: (
    data?: z.infer<typeof GetAllPathsSchema>,
  ) => OberonResponse<Array<{ path: string[] }>>
  getAllUsers: (data?: z.infer<typeof GetAllUsersSchema>) => OberonResponse<OberonUser[]>
  getConfig: (data?: z.infer<typeof GetConfigSchema>) => OberonResponse<OberonSiteConfig>
  getComponent: (
    data: z.infer<typeof GetComponentSchema>,
  ) => OberonResponse<OberonComponentRecord | null>
  getRevision: (data: z.infer<typeof GetRevisionSchema>) => OberonResponse<OberonRevision | null>
  listRevisions: (data: z.infer<typeof ListRevisionsSchema>) => OberonResponse<OberonRevisionMeta[]>
  saveRevision: (data: z.infer<typeof SaveRevisionSchema>) => OberonResponse<OberonRevision>
  restoreRevision: (data: z.infer<typeof RestoreRevisionSchema>) => OberonResponse<OberonRevision>
  renamePage: (data: z.infer<typeof RenamePageSchema>) => OberonResponse<OberonPageMapping>
  migrateData: (
    data?: z.infer<typeof MigrateDataSchema>,
  ) => OberonResponse<StreamResponseChunk<TransformResult | MigrationResult>>
  publishComponent: (
    data: z.infer<typeof PublishComponentSchema>,
  ) => OberonResponse<{ key: string; revisionId: string }>
  unpublishComponent: (data: z.infer<typeof UnpublishComponentSchema>) => OberonResponse<void>
  createRelease: (data: z.infer<typeof CreateReleaseSchema>) => OberonResponse<OberonRelease>
  getRelease: (data: z.infer<typeof GetReleaseSchema>) => OberonResponse<OberonRelease | null>
  listReleases: (data?: z.infer<typeof ListReleasesSchema>) => OberonResponse<OberonRelease[]>
  updateRelease: (data: z.infer<typeof UpdateReleaseSchema>) => OberonResponse<OberonRelease>
  deleteRelease: (data: z.infer<typeof DeleteReleaseSchema>) => OberonResponse<void>
  publishRelease: (
    data: z.infer<typeof PublishReleaseSchema>,
  ) => OberonResponse<PublishedReleaseResult>
  signIn: (data: z.infer<typeof SignInSchema>) => OberonResponse<void>
  signOut: (data?: z.infer<typeof SignOutSchema>) => OberonResponse<void>
}

/*
 * Context
 */

export type ReleaseListContextData = {
  releases: OberonRelease[]
  pages: OberonPageMapping[]
  sharedComponents: OberonSharedComponentRecord[]
}

type DescriminatedContext =
  | {
      action: "edit"
      data: OberonEditorComponent
      sharedComponents: SharedComponentLibrary
      revisions: OberonRevisionMeta[]
      releases: OberonRelease[]
      returnTo: string | null
    }
  | {
      action: "preview"
      data: OberonEditorComponent
      sharedComponents: SharedComponentLibrary
    }
  | { action: "users"; data: OberonUser[] }
  | { action: "images"; data: OberonImage[] }
  | { action: "pages"; data: null }
  | { action: "library"; data: OberonSharedComponentRecord[] }
  | { action: "releases"; data: ReleaseListContextData }
  | { action: "site"; data: OberonSiteConfig }
  | {
      action: "login"
      data: { callbackUrl: string; email: string; token: string }
    }

export type OberonClientContext = DescriminatedContext & {
  slug: string
}

const OberonQueryParamValueSchema = z.union([z.string(), z.number(), z.boolean()]).transform(String)

export const OberonQueryParamsSchema = z.record(
  z.string(),
  z.union([OberonQueryParamValueSchema, z.array(OberonQueryParamValueSchema), z.undefined()]),
)

export type OberonQueryParams = z.infer<typeof OberonQueryParamsSchema>

export const OberonClientContextRequestSchema = z.object({
  path: z.array(z.string()),
  searchParams: OberonQueryParamsSchema,
})

export type OberonClientContextRequest = z.infer<typeof OberonClientContextRequestSchema>

export type OberonImageTransform = ImageTransform

export type OberonNavigation = {
  navigate: (href: string) => void
  notFound: () => never
  refresh: () => void
}

type UnwrappedResult<TResponse> =
  TResponse extends OberonResponse<infer TResult> ? TResult : Awaited<TResponse>

export type OberonClientActions = {
  [Key in keyof OberonServerActions]: (
    ...props: Parameters<OberonServerActions[Key]>
  ) => Promise<UnwrappedResult<ReturnType<OberonServerActions[Key]>>>
}

export type OberonContext = {
  actions: OberonClientActions
  context: OberonClientContext
  navigation: OberonNavigation
}
