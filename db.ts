import { neon } from '@neondatabase/serverless';
import fs from 'fs';
import path from 'path';
import { Lead, Campaign, MessageTemplate } from './src/types.js';
import dotenv from "dotenv";

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;
const DATA_FILE = path.join(process.cwd(), "data.json");

const DEFAULT_TEMPLATES = [
  {
    id: "tpl-1",
    name: "Web & Mobile Dev Proposal",
    subject: "Accelerating {businessName}'s digital growth",
    body: "Hi {businessName} team,\n\nI was looking at businesses in {area} and came across your website. I noticed some areas where we could help optimize your site's performance and mobile experience, potentially boosting user conversion.\n\nOur agency specializes in building fast, high-converting custom applications. Would you be open to a quick 10-minute chat this week to explore ideas for {businessName}?\n\nBest regards,\nLead Generation Team",
    channel: "Email" as const
  },
  {
    id: "tpl-2",
    name: "WhatsApp Quick Intro",
    body: "Hello! I saw {businessName} listed in {area}. We design high-converting websites and mobile apps for local businesses. Would you be open to seeing a quick 3D mockup of how your online portal could look to attract more customers? Let me know! 😊",
    channel: "WhatsApp" as const
  },
  {
    id: "tpl-3",
    name: "LinkedIn Partnership Outreach",
    body: "Hi there! Came across {businessName} on our research on top firms in {area}. Love your business profile. I'd love to connect and share some modern web/mobile design trends we've been implementing for local leaders that are boosting retention. Let's connect!",
    channel: "LinkedIn" as const
  }
];

export function isNeonEnabled(): boolean {
  return !!DATABASE_URL;
}

const sql = DATABASE_URL ? neon(DATABASE_URL) : null;

// Helpers to read/write JSON DB
function readLocalFile(): { leads: any[]; campaigns: any[]; templates: any[] } {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const initial = { leads: [], campaigns: [], templates: DEFAULT_TEMPLATES };
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
      return initial;
    }
    const content = fs.readFileSync(DATA_FILE, "utf-8");
    return JSON.parse(content);
  } catch (e) {
    console.error("Local database read error:", e);
    return { leads: [], campaigns: [], templates: DEFAULT_TEMPLATES };
  }
}

function writeLocalFile(data: any) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
  } catch (e) {
    console.error("Local database write error:", e);
  }
}

export async function initDatabase() {
  if (isNeonEnabled() && sql) {
    console.log("Connecting to Neon PostgreSQL...");
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS campaigns (
          id VARCHAR(50) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          business_type VARCHAR(255) NOT NULL,
          area VARCHAR(255) NOT NULL,
          status VARCHAR(50) NOT NULL,
          leads_count INTEGER DEFAULT 0,
          contacted_count INTEGER DEFAULT 0,
          interested_count INTEGER DEFAULT 0,
          converted_count INTEGER DEFAULT 0,
          created_at VARCHAR(100) NOT NULL,
          leads JSONB DEFAULT '[]'::jsonb,
          leads_limit INTEGER DEFAULT 10,
          requires_email BOOLEAN DEFAULT FALSE,
          requires_website BOOLEAN DEFAULT FALSE,
          requires_whatsapp BOOLEAN DEFAULT FALSE
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS leads (
          id VARCHAR(50) PRIMARY KEY,
          business_name VARCHAR(255) NOT NULL,
          category VARCHAR(255),
          area VARCHAR(255),
          address TEXT,
          website TEXT,
          phone VARCHAR(100),
          whatsapp VARCHAR(100),
          email VARCHAR(255),
          status VARCHAR(50) NOT NULL,
          source_query TEXT,
          created_at VARCHAR(100) NOT NULL,
          outreach_history JSONB DEFAULT '[]'::jsonb,
          notes TEXT
        )
      `;

      try {
        await sql`
          ALTER TABLE leads ADD COLUMN IF NOT EXISTS ai_insight JSONB DEFAULT 'null'::jsonb
        `;
      } catch (alterErr) {
        console.warn("Could not alter leads table to add ai_insight column (might already exist or permission issue):", alterErr);
      }

      try {
        await sql`
          ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS leads_limit INTEGER DEFAULT 10
        `;
      } catch (alterErr) {
        console.warn("Could not alter campaigns table to add leads_limit column (might already exist or permission issue):", alterErr);
      }

      try {
        await sql`
          ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS requires_email BOOLEAN DEFAULT FALSE
        `;
      } catch (alterErr) {
        console.warn("Could not alter campaigns table to add requires_email:", alterErr);
      }

      try {
        await sql`
          ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS requires_website BOOLEAN DEFAULT FALSE
        `;
      } catch (alterErr) {
        console.warn("Could not alter campaigns table to add requires_website:", alterErr);
      }

      try {
        await sql`
          ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS requires_whatsapp BOOLEAN DEFAULT FALSE
        `;
      } catch (alterErr) {
        console.warn("Could not alter campaigns table to add requires_whatsapp:", alterErr);
      }

      await sql`
        CREATE TABLE IF NOT EXISTS templates (
          id VARCHAR(50) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          subject VARCHAR(255),
          body TEXT NOT NULL,
          channel VARCHAR(50) NOT NULL
        )
      `;

      // Pre-populate default templates if empty
      const existingCount = await sql`SELECT COUNT(*)::int as count FROM templates`;
      if (existingCount[0].count === 0) {
        console.log("Pre-populating templates in Neon...");
        for (const t of DEFAULT_TEMPLATES) {
          await sql`
            INSERT INTO templates (id, name, subject, body, channel)
            VALUES (${t.id}, ${t.name}, ${t.subject || null}, ${t.body}, ${t.channel})
          `;
        }
      }
      console.log("Neon Database initialized successfully!");
    } catch (err) {
      console.error("Neon DB schema creation failed, will try local fallback:", err);
    }
  } else {
    console.log("Neon is not configured. Initializing local database file...");
    readLocalFile();
  }
}

// Map database row to app interface
function mapLeadFromDb(row: any): Lead {
  return {
    id: row.id,
    businessName: row.business_name,
    category: row.category || "",
    area: row.area || "",
    address: row.address || "",
    website: row.website || "",
    phone: row.phone || "",
    whatsapp: row.whatsapp || "",
    email: row.email || "",
    status: row.status,
    notes: row.notes || "",
    sourceQuery: row.source_query || "",
    createdAt: row.created_at,
    outreachHistory: Array.isArray(row.outreach_history) ? row.outreach_history : (typeof row.outreach_history === 'string' ? JSON.parse(row.outreach_history) : (row.outreach_history || [])),
    aiInsight: row.ai_insight ? (typeof row.ai_insight === 'string' ? JSON.parse(row.ai_insight) : row.ai_insight) : undefined,
  };
}

function mapCampaignFromDb(row: any): Campaign {
  return {
    id: row.id,
    name: row.name,
    businessType: row.business_type,
    area: row.area,
    status: row.status,
    leadsCount: row.leads_count || 0,
    contactedCount: row.contacted_count || 0,
    interestedCount: row.interested_count || 0,
    convertedCount: row.converted_count || 0,
    createdAt: row.created_at,
    leads: Array.isArray(row.leads) ? row.leads : (typeof row.leads === 'string' ? JSON.parse(row.leads) : (row.leads || [])),
    leadsLimit: row.leads_limit || 10,
    requiresEmail: !!row.requires_email,
    requiresWebsite: !!row.requires_website,
    requiresWhatsapp: !!row.requires_whatsapp,
  };
}

function mapTemplateFromDb(row: any): MessageTemplate {
  return {
    id: row.id,
    name: row.name,
    subject: row.subject || "",
    body: row.body,
    channel: row.channel,
  };
}

// LEADS
export async function getLeads(): Promise<Lead[]> {
  if (isNeonEnabled() && sql) {
    try {
      const rows = await sql`SELECT * FROM leads ORDER BY created_at DESC`;
      return rows.map(mapLeadFromDb);
    } catch (e) {
      console.error("Neon getLeads failed, trying local fallback", e);
    }
  }
  const file = readLocalFile();
  return file.leads;
}

export async function saveLead(lead: Lead): Promise<Lead> {
  if (isNeonEnabled() && sql) {
    try {
      const existing = await sql`SELECT id FROM leads WHERE id = ${lead.id}`;
      const outreachJson = JSON.stringify(lead.outreachHistory || []);
      const aiInsightJson = lead.aiInsight ? JSON.stringify(lead.aiInsight) : null;
      
      if (existing.length > 0) {
        await sql`
          UPDATE leads SET
            business_name = ${lead.businessName},
            category = ${lead.category || null},
            area = ${lead.area || null},
            address = ${lead.address || null},
            website = ${lead.website || null},
            phone = ${lead.phone || null},
            whatsapp = ${lead.whatsapp || null},
            email = ${lead.email || null},
            status = ${lead.status},
            source_query = ${lead.sourceQuery || null},
            outreach_history = ${outreachJson},
            ai_insight = ${aiInsightJson},
            notes = ${lead.notes || null}
          WHERE id = ${lead.id}
        `;
      } else {
        await sql`
          INSERT INTO leads (
            id, business_name, category, area, address, website,
            phone, whatsapp, email, status, source_query, created_at, outreach_history, notes, ai_insight
          ) VALUES (
            ${lead.id}, ${lead.businessName}, ${lead.category || null}, ${lead.area || null},
            ${lead.address || null}, ${lead.website || null}, ${lead.phone || null},
            ${lead.whatsapp || null}, ${lead.email || null}, ${lead.status},
            ${lead.sourceQuery || null}, ${lead.createdAt}, ${outreachJson}, ${lead.notes || null}, ${aiInsightJson}
          )
        `;
      }
      return lead;
    } catch (e) {
      console.error("Neon saveLead failed, using local fallback:", e);
    }
  }

  const file = readLocalFile();
  const existingIdx = file.leads.findIndex(l => l.id === lead.id);
  if (existingIdx >= 0) {
    file.leads[existingIdx] = lead;
  } else {
    file.leads.push(lead);
  }
  writeLocalFile(file);
  return lead;
}

export async function deleteLead(id: string): Promise<boolean> {
  if (isNeonEnabled() && sql) {
    try {
      // 1. Delete from leads table
      await sql`DELETE FROM leads WHERE id = ${id}`;

      // 2. Remove this lead from any campaign's leads array and update campaign counts
      const campaignsRows = await sql`SELECT * FROM campaigns`;
      const campaigns = campaignsRows.map(mapCampaignFromDb);

      for (const campaign of campaigns) {
        const hasLead = campaign.leads && campaign.leads.some((l: any) => l.id === id);
        if (hasLead) {
          const updatedLeads = campaign.leads.filter((l: any) => l.id !== id);
          
          const leadsCount = updatedLeads.length;
          const contactedCount = updatedLeads.filter((l: any) => l.status === "Contacted" || l.status === "Interested" || l.status === "Converted").length;
          const interestedCount = updatedLeads.filter((l: any) => l.status === "Interested").length;
          const convertedCount = updatedLeads.filter((l: any) => l.status === "Converted").length;

          const leadsJson = JSON.stringify(updatedLeads);

          await sql`
            UPDATE campaigns SET
              leads_count = ${leadsCount},
              contacted_count = ${contactedCount},
              interested_count = ${interestedCount},
              converted_count = ${convertedCount},
              leads = ${leadsJson}
            WHERE id = ${campaign.id}
          `;
        }
      }
    } catch (e) {
      console.error("Neon deleteLead failed, using local fallback:", e);
    }
  }

  // Always keep local fallback in sync
  const file = readLocalFile();
  file.leads = file.leads.filter(l => l.id !== id);

  // Sync campaigns in fallback file
  if (file.campaigns && Array.isArray(file.campaigns)) {
    file.campaigns = file.campaigns.map((camp: any) => {
      const hasLead = camp.leads && camp.leads.some((l: any) => l.id === id);
      if (hasLead) {
        const updatedLeads = camp.leads.filter((l: any) => l.id !== id);
        return {
          ...camp,
          leads: updatedLeads,
          leadsCount: updatedLeads.length,
          contactedCount: updatedLeads.filter((l: any) => l.status === "Contacted" || l.status === "Interested" || l.status === "Converted").length,
          interestedCount: updatedLeads.filter((l: any) => l.status === "Interested").length,
          convertedCount: updatedLeads.filter((l: any) => l.status === "Converted").length,
        };
      }
      return camp;
    });
  }

  writeLocalFile(file);
  return true;
}

export async function deleteLeadsBulk(ids: string[]): Promise<boolean> {
  if (isNeonEnabled() && sql) {
    try {
      // 1. Delete from leads table
      await sql`DELETE FROM leads WHERE id = ANY(${ids})`;

      // 2. Remove these leads from any campaign's leads array and update campaign counts
      const campaignsRows = await sql`SELECT * FROM campaigns`;
      const campaigns = campaignsRows.map(mapCampaignFromDb);

      for (const campaign of campaigns) {
        const campaignLeads = campaign.leads || [];
        const initialLength = campaignLeads.length;
        const updatedLeads = campaignLeads.filter((l: any) => {
          const lid = typeof l === 'string' ? l : (l && l.id);
          return lid && !ids.includes(lid);
        });

        if (updatedLeads.length !== initialLength) {
          const leadsCount = updatedLeads.length;
          const remainingLeadIds = updatedLeads.map((l: any) => typeof l === 'string' ? l : l.id);
          let contactedCount = 0;
          let interestedCount = 0;
          let convertedCount = 0;
          
          if (remainingLeadIds.length > 0) {
            const activeLeads = await sql`SELECT id, status FROM leads WHERE id = ANY(${remainingLeadIds})`;
            contactedCount = activeLeads.filter((l: any) => l.status === "Contacted" || l.status === "Interested" || l.status === "Converted").length;
            interestedCount = activeLeads.filter((l: any) => l.status === "Interested" || l.status === "Converted").length;
            convertedCount = activeLeads.filter((l: any) => l.status === "Converted").length;
          }

          const leadsJson = JSON.stringify(updatedLeads);

          await sql`
            UPDATE campaigns SET
              leads_count = ${leadsCount},
              contacted_count = ${contactedCount},
              interested_count = ${interestedCount},
              converted_count = ${convertedCount},
              leads = ${leadsJson}
            WHERE id = ${campaign.id}
          `;
        }
      }
    } catch (e) {
      console.error("Neon deleteLeadsBulk failed, using local fallback:", e);
    }
  }

  // Always keep local fallback in sync
  const file = readLocalFile();
  file.leads = file.leads.filter(l => !ids.includes(l.id));

  // Sync campaigns in fallback file
  if (file.campaigns && Array.isArray(file.campaigns)) {
    file.campaigns = file.campaigns.map((camp: any) => {
      const campaignLeads = camp.leads || [];
      const updatedLeads = campaignLeads.filter((l: any) => {
        const lid = typeof l === 'string' ? l : (l && l.id);
        return lid && !ids.includes(lid);
      });
      
      if (updatedLeads.length !== campaignLeads.length) {
        const remainingIds = updatedLeads.map((l: any) => typeof l === 'string' ? l : l.id);
        const activeLeads = file.leads.filter(l => remainingIds.includes(l.id));
        return {
          ...camp,
          leads: updatedLeads,
          leadsCount: updatedLeads.length,
          contactedCount: activeLeads.filter((l: any) => l.status === "Contacted" || l.status === "Interested" || l.status === "Converted").length,
          interestedCount: activeLeads.filter((l: any) => l.status === "Interested" || l.status === "Converted").length,
          convertedCount: activeLeads.filter((l: any) => l.status === "Converted").length,
        };
      }
      return camp;
    });
  }

  writeLocalFile(file);
  return true;
}

// CAMPAIGNS
export async function getCampaigns(): Promise<Campaign[]> {
  if (isNeonEnabled() && sql) {
    try {
      const rows = await sql`SELECT * FROM campaigns ORDER BY created_at DESC`;
      return rows.map(mapCampaignFromDb);
    } catch (e) {
      console.error("Neon getCampaigns failed, using local fallback:", e);
    }
  }
  const file = readLocalFile();
  return file.campaigns;
}

export async function saveCampaign(campaign: Campaign): Promise<Campaign> {
  if (isNeonEnabled() && sql) {
    try {
      const existing = await sql`SELECT id FROM campaigns WHERE id = ${campaign.id}`;
      const leadsJson = JSON.stringify(campaign.leads || []);
      
      if (existing.length > 0) {
        await sql`
          UPDATE campaigns SET
            name = ${campaign.name},
            business_type = ${campaign.businessType},
            area = ${campaign.area},
            status = ${campaign.status},
            leads_count = ${campaign.leadsCount},
            contacted_count = ${campaign.contactedCount},
            interested_count = ${campaign.interestedCount},
            converted_count = ${campaign.convertedCount},
            leads = ${leadsJson},
            leads_limit = ${campaign.leadsLimit || 10},
            requires_email = ${!!campaign.requiresEmail},
            requires_website = ${!!campaign.requiresWebsite},
            requires_whatsapp = ${!!campaign.requiresWhatsapp}
          WHERE id = ${campaign.id}
        `;
      } else {
        await sql`
          INSERT INTO campaigns (
            id, name, business_type, area, status, leads_count,
            contacted_count, interested_count, converted_count, created_at, leads, leads_limit,
            requires_email, requires_website, requires_whatsapp
          ) VALUES (
            ${campaign.id}, ${campaign.name}, ${campaign.businessType}, ${campaign.area},
            ${campaign.status}, ${campaign.leadsCount}, ${campaign.contactedCount},
            ${campaign.interestedCount}, ${campaign.convertedCount}, ${campaign.createdAt}, ${leadsJson}, ${campaign.leadsLimit || 10},
            ${!!campaign.requiresEmail}, ${!!campaign.requiresWebsite}, ${!!campaign.requiresWhatsapp}
          )
        `;
      }
      return campaign;
    } catch (e) {
      console.error("Neon saveCampaign failed, using local fallback:", e);
    }
  }

  const file = readLocalFile();
  const existingIdx = file.campaigns.findIndex(c => c.id === campaign.id);
  if (existingIdx >= 0) {
    file.campaigns[existingIdx] = campaign;
  } else {
    file.campaigns.push(campaign);
  }
  writeLocalFile(file);
  return campaign;
}

export async function deleteCampaign(id: string): Promise<boolean> {
  if (isNeonEnabled() && sql) {
    try {
      await sql`DELETE FROM campaigns WHERE id = ${id}`;
      return true;
    } catch (e) {
      console.error("Neon deleteCampaign failed, using local fallback:", e);
    }
  }
  const file = readLocalFile();
  file.campaigns = file.campaigns.filter(c => c.id !== id);
  writeLocalFile(file);
  return true;
}

// TEMPLATES
export async function getTemplates(): Promise<MessageTemplate[]> {
  if (isNeonEnabled() && sql) {
    try {
      const rows = await sql`SELECT * FROM templates ORDER BY id ASC`;
      return rows.map(mapTemplateFromDb);
    } catch (e) {
      console.error("Neon getTemplates failed, using local fallback:", e);
    }
  }
  const file = readLocalFile();
  return file.templates;
}

export async function saveTemplate(template: MessageTemplate): Promise<MessageTemplate> {
  if (isNeonEnabled() && sql) {
    try {
      const existing = await sql`SELECT id FROM templates WHERE id = ${template.id}`;
      
      if (existing.length > 0) {
        await sql`
          UPDATE templates SET
            name = ${template.name},
            subject = ${template.subject || null},
            body = ${template.body},
            channel = ${template.channel}
          WHERE id = ${template.id}
        `;
      } else {
        await sql`
          INSERT INTO templates (id, name, subject, body, channel)
          VALUES (${template.id}, ${template.name}, ${template.subject || null}, ${template.body}, ${template.channel})
        `;
      }
      return template;
    } catch (e) {
      console.error("Neon saveTemplate failed, using local fallback:", e);
    }
  }

  const file = readLocalFile();
  const existingIdx = file.templates.findIndex(t => t.id === template.id);
  if (existingIdx >= 0) {
    file.templates[existingIdx] = template;
  } else {
    file.templates.push(template);
  }
  writeLocalFile(file);
  return template;
}

export async function deleteTemplate(id: string): Promise<boolean> {
  if (isNeonEnabled() && sql) {
    try {
      await sql`DELETE FROM templates WHERE id = ${id}`;
      return true;
    } catch (e) {
      console.error("Neon deleteTemplate failed, using local fallback:", e);
    }
  }
  const file = readLocalFile();
  file.templates = file.templates.filter(t => t.id !== id);
  writeLocalFile(file);
  return true;
}
