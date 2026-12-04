import { defineConfig, type HeadConfig } from "vitepress";

const SITE = "https://routik.taher.one";
const IMAGE = `${SITE}/og.jpg`;
const IMAGE_ALT = "routik: schema-first API router for Express with OpenAPI docs";

export default defineConfig({
  lang: "en-US",
  title: "routik",
  description:
    "routik is a schema-first API router for Express with Zod validation and automatic OpenAPI 3.1 and Swagger UI documentation.",
  srcDir: ".",
  cleanUrls: true,
  sitemap: { hostname: SITE },
  head: [
    ["link", { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }],
    ["meta", { property: "og:site_name", content: "routik" }],
    ["meta", { property: "og:image", content: IMAGE }],
    ["meta", { property: "og:image:width", content: "1200" }],
    ["meta", { property: "og:image:height", content: "630" }],
    ["meta", { property: "og:image:alt", content: IMAGE_ALT }],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    ["meta", { name: "twitter:image", content: IMAGE }],
  ],
  // Tags that differ per page: canonical URL, social title and description
  transformHead({ pageData, title, description }) {
    if (pageData.isNotFound) return [["meta", { name: "robots", content: "noindex" }]];
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, "$1").replace(/\.md$/, "");
    const url = `${SITE}/${path}`;
    const tags: HeadConfig[] = [
      ["link", { rel: "canonical", href: url }],
      ["meta", { property: "og:type", content: path ? "article" : "website" }],
      ["meta", { property: "og:url", content: url }],
      ["meta", { property: "og:title", content: title }],
      ["meta", { property: "og:description", content: description }],
      ["meta", { name: "twitter:title", content: title }],
      ["meta", { name: "twitter:description", content: description }],
    ];
    if (!path) {
      tags.push(["script", { type: "application/ld+json" }, JSON.stringify({
        "@context": "https://schema.org",
        "@type": "SoftwareSourceCode",
        name: "routik",
        description,
        url,
        codeRepository: "https://github.com/TaherAhmedAshraf/routik",
        programmingLanguage: "TypeScript",
        runtimePlatform: "Node.js",
        license: "https://opensource.org/license/mit",
        author: { "@type": "Person", name: "Taher Ahmed", url: "https://github.com/TaherAhmedAshraf" },
        sameAs: ["https://www.npmjs.com/package/routik"],
      })]);
    }
    return tags;
  },
  themeConfig: {
    logo: { src: "/logo.png", alt: "routik logo", width: 24, height: 24 },
    siteTitle: "routik",
    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "API", link: "/api/" },
      { text: "Examples", link: "/examples/crud" },
    ],
    sidebar: {
      "/guide/": [
        {
          text: "Getting Started",
          items: [
            { text: "Introduction", link: "/guide/getting-started" },
            { text: "Installation", link: "/guide/installation" },
            { text: "First Route", link: "/guide/first-route" },
            { text: "Quick Start", link: "/guide/quick-start" },
          ],
        },
        {
          text: "Schema Types",
          items: [
            { text: "Overview", link: "/guide/schema-types" },
            { text: "Basic Types", link: "/guide/schema-basic" },
            { text: "Optional & Enum", link: "/guide/schema-optional" },
            { text: "Objects & Arrays", link: "/guide/schema-objects" },
            { text: "Unions", link: "/guide/schema-unions" },
          ],
        },
        {
          text: "Reference",
          items: [
            { text: "Validation", link: "/guide/validation" },
            { text: "Middlewares", link: "/guide/middlewares" },
            { text: "Sub-routers", link: "/guide/sub-routers" },
            { text: "OpenAPI", link: "/guide/openapi" },
          ],
        },
      ],
      "/api/": [
        {
          text: "API Reference",
          items: [
            { text: "Overview", link: "/api/" },
            { text: "Type Builders", link: "/api/type-builders" },
          ],
        },
      ],
      "/examples/": [
        {
          text: "Examples",
          items: [
            { text: "CRUD API", link: "/examples/crud" },
            { text: "Full API", link: "/examples/full-api" },
            { text: "Production API", link: "/examples/production" },
          ],
        },
      ],
    },
    socialLinks: [
      { icon: "github", link: "https://github.com/TaherAhmedAshraf/routik" },
      { icon: "npm", link: "https://www.npmjs.com/package/routik" },
    ],
    search: {
      provider: "local",
    },
    footer: {
      message: "Released under the MIT License.",
      copyright: "Copyright © 2026",
    },
  },
  markdown: {
    theme: {
      light: "github-light",
      dark: "github-dark",
    },
    lineNumbers: false,
  },
});
