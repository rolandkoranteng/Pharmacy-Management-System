export type DocSection = {
  id: string;
  title: string;
  paragraphs: string[];
  steps?: string[];
  code?: { title: string; language: string; value: string }[];
  note?: string;
  link?: { label: string; href: string };
};

export type DocArticle = {
  slug: string;
  title: string;
  description: string;
  group: "Getting started" | "Build your backend" | "Reference";
  icon: "book" | "terminal" | "layers" | "database" | "shield" | "folder" | "radio" | "key" | "settings" | "code";
  time: string;
  sections: DocSection[];
};

export const articles: DocArticle[] = [
  {
    slug: "introduction", title: "Introduction", description: "Your backend, in one place. Explore MyBaaS and find everything you need to start building.", group: "Getting started", icon: "book", time: "3 min read",
    sections: [
      { id: "meet-mybaas", title: "Meet MyBaaS", paragraphs: ["MyBaaS brings your project’s database, authentication, file storage, and real-time activity into a single dashboard. Spend less time switching tools and more time building your application.", "These guides walk through the current dashboard, explain its core concepts, and help you explore the E-commerce App example."], note: "This workspace is a frontend preview. Dashboard data is illustrative; the real-time feed is simulated, and settings are saved in your browser. A backend service is not connected." },
      { id: "what-you-can-build", title: "A home for your backend", paragraphs: ["Start with a project, then explore its data, users, files, and event stream. Each part of the dashboard represents a service your application can connect to when your backend is ready."] },
      { id: "how-it-fits-together", title: "How it fits together", paragraphs: ["A project groups your application’s resources. Database tables hold structured records; authentication represents user identities; storage holds files; real-time channels carry events as data changes."], steps: ["Explore the example project and its resources.", "Preview your application’s configuration in Settings.", "Use the real-time simulator to inspect an event flow.", "Connect and validate your backend before using the dashboard in production."] },
      { id: "where-to-start", title: "Where to start", paragraphs: ["New to the workspace? Follow the quickstart to run the app locally and explore your first project. If you already know your way around, jump directly to a service guide."], link: { label: "Follow the quickstart", href: "/docs/quickstart" } },
    ],
  },
  {
    slug: "quickstart", title: "Quickstart", description: "Run the workspace, explore your project, and inspect your first real-time event.", group: "Getting started", icon: "terminal", time: "5 min read",
    sections: [
      { id: "run-locally", title: "1. Run the app locally", paragraphs: ["Open a terminal in the stackly project directory. Install the project’s dependencies, then start the development server. Use the local address printed in your terminal."], code: [{ title: "Terminal", language: "shell", value: "npm install\nnpm run dev\n\n# Open the local URL printed by Next.js" }], note: "Use a Node.js version compatible with the Next.js version in package.json. If a development server is already running, use that server’s URL." },
      { id: "explore-project", title: "2. Explore your project", paragraphs: ["Open the dashboard and choose Projects in the sidebar. The example project cards show how applications and their resources are organized. Open Database to inspect the sample products table."], link: { label: "Open the dashboard", href: "/dashboard" } },
      { id: "configure-project", title: "3. Configure the preview", paragraphs: ["In Settings, edit your project name, description, region, or preferences. Select Save changes to keep the configuration in this browser. Discard restores the most recently saved values."], note: "Saving here updates the local preview. It does not provision infrastructure, change a deployed application, or connect an external account.", link: { label: "Open project settings", href: "/dashboard/settings" } },
      { id: "first-event", title: "4. Inspect your first event", paragraphs: ["Open Real-time and select Send test event. Click the event type or payload to inspect the message. Try selecting a table, changing the event filter, and pausing the simulated stream."], link: { label: "Try the event simulator", href: "/dashboard/realtime" } },
      { id: "next-steps", title: "Next steps", paragraphs: ["Explore the service guides to understand the dashboard’s structure. Before building against a live service, define your backend endpoints, authentication rules, and event protocol."], link: { label: "Understand project structure", href: "/docs/projects" } },
    ],
  },
  {
    slug: "projects", title: "Projects", description: "Understand how your application’s resources are organized in MyBaaS.", group: "Getting started", icon: "layers", time: "3 min read",
    sections: [
      { id: "project-overview", title: "One application, one project", paragraphs: ["A project is the organizing unit for your application. The Projects page presents example applications with their status, record counts, users, and storage usage. The current workspace uses sample data to demonstrate this structure."], link: { label: "Browse projects", href: "/dashboard/projects" } },
      { id: "project-resources", title: "Project resources", paragraphs: ["Use the dashboard sidebar to explore Database, Authentication, Storage, API Keys, Real-time, and Settings. The shared layout keeps these services close while you move between them."], steps: ["Database: structured application records and tables.", "Authentication: users and sign-in configuration.", "Storage: files, folders, and usage information.", "Real-time: event channels and payload inspection.", "Settings: project details, access, and configuration."] },
      { id: "environments", title: "Plan your environments", paragraphs: ["For a live deployment, keep development and production resources separate. The current preview does not provision separate environments or switch backend connections. Treat environment labels and metrics as example data."], link: { label: "Configure your project", href: "/docs/settings" } },
    ],
  },
  {
    slug: "database", title: "Database", description: "Find your tables, explore sample records, and understand your data model.", group: "Build your backend", icon: "database", time: "4 min read",
    sections: [
      { id: "browse-tables", title: "Explore your tables", paragraphs: ["The Database page shows an e-commerce data model with products, orders, users, and related tables. The products grid contains sample records with identifiers, names, prices, categories, stock, and creation dates."], link: { label: "Open Database", href: "/dashboard/database" } },
      { id: "record-shape", title: "Understand a record", paragraphs: ["Each record represents one entity, such as a product. Choose stable identifiers and explicit field types when implementing your backend. This example illustrates a product’s shape; it is not a live response from this workspace."], code: [{ title: "Example product", language: "json", value: '{\n  "id": "product_001",\n  "name": "Wireless Headphones",\n  "price": 89.00,\n  "category": "Electronics",\n  "stock": 24\n}' }] },
      { id: "table-tools", title: "Dashboard tools", paragraphs: ["The page includes tabs for Tables, Query Editor, Schema, Indexes, SQL Logs, and Backups. These present the intended service areas. Database mutations, SQL execution, and backup operations require a connected backend."], note: "The current table view is a UI preview. Do not expect edits or queries to update a database." },
      { id: "database-events", title: "Preview database events", paragraphs: ["Use the Real-time page to inspect simulated INSERT, UPDATE, and DELETE messages. Filter by table and event type to explore the messages your application might handle."], link: { label: "Read the real-time guide", href: "/docs/realtime" } },
    ],
  },
  {
    slug: "authentication", title: "Authentication", description: "Explore user management, sign-in screens, and authentication configuration.", group: "Build your backend", icon: "shield", time: "4 min read",
    sections: [
      { id: "user-management", title: "User management", paragraphs: ["The Authentication dashboard presents sample users, activity metrics, and sign-in configuration. It is the intended home for managing your application’s identities."], link: { label: "Open Authentication", href: "/dashboard/auth" } },
      { id: "sign-in-flows", title: "Sign-in and sign-up", paragraphs: ["The sign-in and sign-up pages share a split-card design with email and password fields and Google and GitHub buttons. Sign-up includes password hints, and both forms support password visibility controls."], note: "These forms currently prevent submission. They do not create accounts, authenticate users, send reset emails, or start OAuth flows.", link: { label: "Preview the sign-in page", href: "/auth/sign-in" } },
      { id: "redirects", title: "Redirect configuration", paragraphs: ["Settings includes a Site URL and Default redirect URL for planning your authentication flow. These values are saved locally in the preview. A backend implementation must validate allowed redirects before using them."], link: { label: "Configure project settings", href: "/dashboard/settings" } },
      { id: "auth-events", title: "Authentication events", paragraphs: ["Choose Authentication Events in the real-time simulator to inspect sample SIGNED_IN and SIGNED_OUT events. The payload includes a sample user identifier and provider. These events are generated locally."], link: { label: "Explore event channels", href: "/docs/realtime" } },
    ],
  },
  {
    slug: "storage", title: "Storage", description: "Explore files, folders, and storage usage for your application.", group: "Build your backend", icon: "folder", time: "3 min read",
    sections: [
      { id: "file-browser", title: "Your file browser", paragraphs: ["The Storage page organizes sample assets into files and folders. It provides grid and list presentations, a storage usage summary, and an example file-details panel."], link: { label: "Open Storage", href: "/dashboard/storage" } },
      { id: "file-details", title: "File details", paragraphs: ["The details panel illustrates the information you may want to track for each file: its name, size, type, location, and URL. Choose a consistent folder structure for product images, avatars, and application documents."], code: [{ title: "Example folder structure", language: "text", value: "assets/\n  products/\n    headphones.png\n  avatars/\n    user_001.png\n  documents/\n    getting-started.pdf" }] },
      { id: "storage-access", title: "Uploads and access", paragraphs: ["File upload, download, deletion, and link-sharing controls represent the intended workflow. They need a connected storage service before they can operate on real assets."], note: "Sample storage metrics and file lists are illustrative. No storage bucket is provisioned by the preview." },
    ],
  },
  {
    slug: "realtime", title: "Real-time", description: "Follow database changes, authentication activity, custom events, and presence.", group: "Build your backend", icon: "radio", time: "5 min read",
    sections: [
      { id: "event-stream", title: "Explore the event stream", paragraphs: ["The Real-time page starts with a simulated connection. A sample event arrives every four seconds while the stream is connected and running. The feed retains the latest 50 events across all channels and displays times in UTC."], link: { label: "Open Real-time", href: "/dashboard/realtime" } },
      { id: "event-sources", title: "Choose an event source", paragraphs: ["Use the four source tabs to switch between different kinds of application activity."], steps: ["Database Changes: INSERT, UPDATE, and DELETE events, filtered by table.", "Authentication Events: SIGNED_IN and SIGNED_OUT messages on the auth channel.", "Custom Events: BROADCAST messages on app:notifications.", "Presence: JOIN and LEAVE events on app:online."] },
      { id: "inspect-events", title: "Filter and inspect events", paragraphs: ["Choose a table from the sidebar and an event type from either filter control. Filters apply immediately. Select an event badge or payload to open its details, then use Copy payload to copy the formatted JSON."], code: [{ title: "Example simulated event payload", language: "json", value: '{\n  "id": "demo-12",\n  "table": "products",\n  "action": "insert",\n  "demo": true\n}' }] },
      { id: "stream-controls", title: "Control the simulator", paragraphs: ["Pause stops automatic event generation; Resume starts it again. Send test event adds a message for the selected source, even while paused. Disconnect stops delivery and disables test events until you connect again.", "Clear removes the retained history. If the stream is running, new events will continue to arrive. Reset filters returns to all tables and event types."], note: "The connection status and metrics are demo values. The code examples on this page illustrate a possible WebSocket protocol; a live endpoint is not configured." },
    ],
  },
  {
    slug: "api-keys", title: "API keys", description: "Understand key types, environments, and how credentials fit into your application.", group: "Build your backend", icon: "key", time: "3 min read",
    sections: [
      { id: "key-types", title: "Key types", paragraphs: ["The API Keys dashboard distinguishes Server and Client keys, with example production, development, and read-only entries. The preview shows how keys, statuses, and usage information could be managed."], link: { label: "Open API Keys", href: "/dashboard/api-keys" } },
      { id: "credential-boundaries", title: "Keep credentials in the right place", paragraphs: ["A server credential belongs on your backend, where it can be kept out of browser bundles. A client credential needs intentionally limited permissions enforced by your backend. A key’s label alone does not enforce access.", "The current preview does not issue or revoke credentials. Example keys and request counts are display data."] },
      { id: "backend-connection", title: "Connect your backend", paragraphs: ["Define your backend’s authentication and authorization contract before integrating a client. Replace sample endpoint and credential placeholders only after your service is running and its permissions are enforced."], link: { label: "Read integration notes", href: "/docs/integration" } },
    ],
  },
  {
    slug: "settings", title: "Project settings", description: "Configure your project preview, manage local team entries, and save preferences.", group: "Build your backend", icon: "settings", time: "5 min read",
    sections: [
      { id: "general", title: "General configuration", paragraphs: ["Edit your project name, slug, description, icon, and region in General. The public URL preview follows the project slug. Site and redirect URLs must use HTTP or HTTPS. Project slugs accept lowercase letters, numbers, and single hyphen separators."], link: { label: "Open Settings", href: "/dashboard/settings" } },
      { id: "saving", title: "Save and discard", paragraphs: ["Edits are kept in a draft until you select Save changes. Saved settings survive a page reload in the same browser. Discard restores your latest saved configuration.", "Analytics, log retention, maintenance mode, and SSL switches update the preview configuration. They do not change a running backend or provision infrastructure."], note: "Browser-local storage is specific to this origin and browser profile. Clearing site data removes the saved configuration." },
      { id: "project-access", title: "Project access", paragraphs: ["Select Add member, enter an email, and choose Developer or Viewer. Duplicate emails are rejected. You can change a non-owner’s role or remove the entry before saving. The owner’s role cannot be changed through this page.", "Invitations are local preview entries. No emails are sent, and no backend permissions are granted."] },
      { id: "variables-and-webhooks", title: "Variables, webhooks, and integrations", paragraphs: ["Environment variable names must be unique and use uppercase letters, digits, and underscores. Use sample values because this preview stores them in the browser.", "Webhook endpoints must use HTTPS. Selecting an integration records a preference without connecting an external account. The preview does not send webhook requests."] },
      { id: "reset", title: "Reset local configuration", paragraphs: ["The Danger Zone lets you restore demo defaults or clear saved local settings. Each action requires you to type the project slug. Both discard unsaved edits; neither deletes a backend project or its data."] },
    ],
  },
  {
    slug: "integration", title: "Integration notes", description: "Understand what is available today and what needs a backend before deployment.", group: "Reference", icon: "code", time: "4 min read",
    sections: [
      { id: "preview-boundary", title: "Current workspace", paragraphs: ["This repository contains the Next.js frontend for MyBaaS. Dashboard resource lists and metrics use sample data. Real-time events are simulated in the browser, and project settings are stored locally."], note: "There is no connected MyBaaS API or published SDK contract in this workspace. Treat integration snippets in the dashboard as illustrative examples." },
      { id: "backend-checklist", title: "Before connecting a backend", paragraphs: ["Choose and document your service contract, then connect each dashboard action to an implemented and tested endpoint."], steps: ["Define resource endpoints, request validation, pagination, and error responses.", "Implement user authentication and resource-level authorization.", "Connect file storage and enforce upload and download permissions.", "Specify WebSocket authentication, subscription messages, and reconnect behavior.", "Persist project settings and team membership on the server."] },
      { id: "example-config", title: "Example server configuration", paragraphs: ["Use your own backend’s environment names and URLs. This template documents the intended separation between a backend endpoint and its server credential. The frontend does not consume these variables yet."], code: [{ title: "Illustrative .env.local", language: "dotenv", value: "# Placeholder configuration — not wired into this frontend\nMYBAAS_API_URL=https://YOUR_BACKEND\nMYBAAS_SERVER_KEY=YOUR_SERVER_CREDENTIAL\n\n# Keep server credentials out of public browser variables." }] },
      { id: "troubleshooting", title: "Troubleshooting the preview", paragraphs: ["If saved settings disappear, check that you are using the same browser profile and origin, and that local storage is available. If the event feed is empty, check the selected source, table and event type, then confirm that the simulator is connected and running.", "A copy action requires browser clipboard access. If copying is unavailable, select the visible code or payload and copy it manually."], link: { label: "Return to the quickstart", href: "/docs/quickstart" } },
    ],
  },
];

export function docHref(slug: string) {
  return slug === "introduction" ? "/docs" : `/docs/${slug}`;
}
