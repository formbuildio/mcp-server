#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import axios from "axios";

const API_KEY = process.env.FORMBUILD_API_KEY;
if (!API_KEY) {
  console.error("FORMBUILD_API_KEY environment variable is required.");
  process.exit(1);
}

const API_BASE = "https://formbuild.io/api/v1";

const apiClient = axios.create({
  baseURL: API_BASE,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    "Content-Type": "application/json"
  }
});

// Create server instance
const server = new McpServer({
  name: "formbuild",
  version: "1.0.0",
});

// 1. Tool to Create a Form
server.tool(
  "create_form",
  "Creates a new form in formbuild.io and returns the unique form ID.",
  {
    name: z.string().describe("The name of the new form (e.g., 'Contact Us')"),
    fields: z.array(
      z.object({
        name: z.string().describe("Internal name of the field (e.g., 'firstName')"),
        label: z.string().describe("Display label of the field"),
        type: z.enum(["text", "email", "textarea", "number", "select", "file"]).describe("Type of input field"),
        required: z.boolean().optional().describe("Whether the field is required"),
        options: z.string().optional().describe("Newline separated options if type is select")
      })
    ).describe("Array of form fields")
  },
  async ({ name, fields }) => {
    try {
      const response = await apiClient.post("/forms", { name, fields });
      return {
        content: [{ type: "text", text: `Form created successfully!\nForm ID: ${response.data.id}\nName: ${response.data.name}` }]
      };
    } catch (error: any) {
      return {
        content: [{ type: "text", text: `Failed to create form: ${error.response?.data?.error || error.message}` }],
        isError: true
      };
    }
  }
);

// 2. Tool to List Forms
server.tool(
  "list_forms",
  "Lists all forms owned by the authenticated user.",
  {
    limit: z.number().optional().describe("Maximum number of forms to return (default 50)"),
    offset: z.number().optional().describe("Pagination offset (default 0)")
  },
  async ({ limit = 50, offset = 0 }) => {
    try {
      const response = await apiClient.get("/forms", { params: { limit, offset } });
      const forms = response.data.data || [];
      const formList = forms.map((f: any) => `- ${f.name} (ID: ${f.id})`).join("\n");
      
      return {
        content: [{ type: "text", text: `Your Forms:\n${formList || "No forms found."}` }]
      };
    } catch (error: any) {
      return {
        content: [{ type: "text", text: `Failed to list forms: ${error.response?.data?.error || error.message}` }],
        isError: true
      };
    }
  }
);

// 3. Tool to Get Submissions
server.tool(
  "get_submissions",
  "Retrieves the latest submissions for a specific form.",
  {
    formId: z.string().describe("The ID of the form"),
    limit: z.number().optional().describe("Maximum number of submissions to return (default 50)")
  },
  async ({ formId, limit = 50 }) => {
    try {
      const response = await apiClient.get(`/forms/${formId}/submissions`, { params: { limit } });
      const subs = response.data.data || [];
      
      if (subs.length === 0) {
        return {
          content: [{ type: "text", text: "No submissions found for this form." }]
        };
      }

      const formatted = subs.map((s: any, i: number) => {
        return `Submission ${i + 1} (${s.createdAt}):\n${JSON.stringify(s.data, null, 2)}`;
      }).join("\n\n");

      return {
        content: [{ type: "text", text: `Submissions for Form ${formId}:\n\n${formatted}` }]
      };
    } catch (error: any) {
      return {
        content: [{ type: "text", text: `Failed to get submissions: ${error.response?.data?.error || error.message}` }],
        isError: true
      };
    }
  }
);

// Start the server
async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

run().catch((error) => {
  console.error("Fatal error running MCP server:", error);
  process.exit(1);
});
