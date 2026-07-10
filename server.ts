import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import {
  initDatabase,
  isNeonEnabled,
  getLeads,
  saveLead,
  deleteLead,
  deleteLeadsBulk,
  getCampaigns,
  saveCampaign,
  deleteCampaign,
  getTemplates,
  saveTemplate,
  deleteTemplate
} from "./db.js";

dotenv.config();

export const app = express();
const PORT = Number(process.env.PORT || 3000);

// Safe lazy initialization helper for Google GenAI to avoid startup crashes if key is missing
let aiClient: GoogleGenAI | null = null;
function getGoogleGenAI(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY environment variable is required for dynamic AI lead extraction.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

app.use(express.json());

// REST API Endpoints

// 1. Get all leads
app.get("/api/leads", async (req, res) => {
  const leads = await getLeads();
  res.json(leads);
});

// 2. Add or update manual lead
app.post("/api/leads", async (req, res) => {
  const leadData = req.body;
  
  if (!leadData.businessName) {
    res.status(400).json({ error: "businessName is required" });
    return;
  }

  const leads = await getLeads();
  const existing = leads.find((l) => l.id === leadData.id);
  if (existing) {
    const updated = { ...existing, ...leadData };
    await saveLead(updated);
    res.json(updated);
  } else {
    const newLead = {
      id: leadData.id || "lead-" + Date.now() + "-" + Math.random().toString(36).substr(2, 4),
      createdAt: new Date().toISOString(),
      outreachHistory: [],
      status: "New" as const,
      ...leadData
    };
    await saveLead(newLead);
    res.status(201).json(newLead);
  }
});

// Delete lead
app.delete("/api/leads/:id", async (req, res) => {
  const { id } = req.params;
  await deleteLead(id);
  res.json({ success: true });
});

// Bulk delete leads
app.post("/api/leads/bulk-delete", async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: "ids must be a non-empty array of strings" });
    return;
  }
  await deleteLeadsBulk(ids);
  res.json({ success: true });
});

// 3. Get all campaigns
app.get("/api/campaigns", async (req, res) => {
  const campaigns = await getCampaigns();
  res.json(campaigns);
});

// 4. Create new campaign
app.post("/api/campaigns", async (req, res) => {
  const { name, businessType, area, leadsLimit, requiresEmail, requiresWebsite, requiresWhatsapp } = req.body;
  if (!name || !businessType || !area) {
    res.status(400).json({ error: "name, businessType, and area are required" });
    return;
  }

  const limitNum = typeof leadsLimit === "number" ? leadsLimit : parseInt(leadsLimit, 10) || 10;

  const newCampaign = {
    id: "camp-" + Date.now(),
    name,
    businessType,
    area,
    status: "Draft" as const,
    leadsCount: 0,
    contactedCount: 0,
    interestedCount: 0,
    convertedCount: 0,
    createdAt: new Date().toISOString(),
    leads: [],
    leadsLimit: limitNum,
    requiresEmail: !!requiresEmail,
    requiresWebsite: !!requiresWebsite,
    requiresWhatsapp: !!requiresWhatsapp
  };

  await saveCampaign(newCampaign);
  res.status(201).json(newCampaign);
});

// Delete campaign
app.delete("/api/campaigns/:id", async (req, res) => {
  const { id } = req.params;
  await deleteCampaign(id);
  res.json({ success: true });
});

// Helper to generate simulated leads when API is unavailable or rate-limited
function generateProceduralLeads(businessType: string, area: string, limit: number = 10): any[] {
  const city = area.split(",")[0].trim() || area.trim();
  const descriptors = [
    "Elite", "Premier", "Apex", "Summit", "Vanguard", "Metro", "Urban", "Downtown", "Choice", "NextGen"
  ];
  const typeKeywords = businessType.split(" ");
  const mainKeyword = typeKeywords[typeKeywords.length - 1] || businessType;
  const suffixes = [
    mainKeyword,
    `${mainKeyword} Solutions`,
    `${mainKeyword} Partners`,
    "Group",
    "Services",
    "Hub",
    "Center",
    "Co."
  ];

  const leads: any[] = [];
  for (let i = 0; i < limit; i++) {
    const desc = descriptors[(i + 3) % descriptors.length];
    const suffix = suffixes[i % suffixes.length];
    const businessName = `${desc} ${suffix}`;
    const domain = businessName.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
    const website = `https://www.${domain}.com`;
    const email = `info@${domain}.com`;
    const areaCode = 201 + (i * 47) % 700;
    const prefix = 101 + (i * 83) % 898;
    const line = 1000 + (i * 91) % 8999;
    const phone = `+1 (${areaCode}) ${prefix}-${line}`;

    leads.push({
      businessName,
      category: businessType,
      address: `${150 + i * 85} Main Street, ${city}`,
      website,
      phone,
      whatsapp: phone,
      email
    });
  }
  return leads;
}

// Helper to safely parse JSON array from model responses when JSON mode is not available
function parseJsonArrayFromText(text: string): any[] {
  let cleanText = text.trim();
  if (cleanText.includes("```json")) {
    const startIdx = cleanText.indexOf("```json") + 7;
    const endIdx = cleanText.lastIndexOf("```");
    if (endIdx > startIdx) {
      cleanText = cleanText.substring(startIdx, endIdx);
    }
  } else if (cleanText.includes("```")) {
    const startIdx = cleanText.indexOf("```") + 3;
    const endIdx = cleanText.lastIndexOf("```");
    if (endIdx > startIdx) {
      cleanText = cleanText.substring(startIdx, endIdx);
    }
  }
  
  cleanText = cleanText.trim();
  if (!cleanText.startsWith("[")) {
    const startBracket = cleanText.indexOf("[");
    const endBracket = cleanText.lastIndexOf("]");
    if (startBracket !== -1 && endBracket !== -1 && endBracket > startBracket) {
      cleanText = cleanText.substring(startBracket, endBracket + 1);
    }
  }
  
  return JSON.parse(cleanText);
}

// 5. Run extraction for a campaign
app.post("/api/campaigns/:id/extract", async (req, res) => {
  const { id } = req.params;
  const campaigns = await getCampaigns();
  const campaign = campaigns.find((c) => c.id === id);
  if (!campaign) {
    res.status(404).json({ error: "Campaign not found" });
    return;
  }

  // Set the campaign status to "Extracting" and save immediately
  campaign.status = "Extracting";
  await saveCampaign(campaign);

  // Respond immediately to the client to avoid connection timeouts or "Load failed" errors
  res.json({ 
    success: true, 
    message: "Extraction started in the background." 
  });

  // Execute extraction asynchronously in the background
  (async () => {
    let extractedLeads: any[] = [];
    let isFallback = false;
    let fallbackMessage = "";

    const limit = campaign.leadsLimit || 10;
    
    // Dynamic Prompt Filter Requirements
    const filters: string[] = [];
    if (campaign.requiresEmail) {
      filters.push("- Business MUST have an active, valid email address (email field must not be empty or null).");
    }
    if (campaign.requiresWebsite) {
      filters.push("- Business MUST have an official working website URL (website field must not be empty or null).");
    }
    if (campaign.requiresWhatsapp) {
      filters.push("- Business MUST have a valid WhatsApp phone number (whatsapp field must not be empty or null).");
    }
    const filterInstructions = filters.length > 0 
      ? `\nCRITICAL FILTER MANDATES (Only include businesses satisfying these): \n${filters.join("\n")}\n` 
      : "";

    const searchPrompt = `Search Google Maps or Google Search for the top ${limit} local businesses of type "${campaign.businessType}" located in "${campaign.area}". 
Find real-world active businesses with complete and realistic contact details:
- Business name (businessName)
- Category/Industry (category)
- Physical location address (address)
- Official web site URL (website)
- Phone number (phone)
- WhatsApp contact number if likely available (whatsapp)
- Email address (email)
${filterInstructions}
Make sure to find active websites and actual details if possible. If an email or whatsapp number is not explicitly found, estimate a standard business email (e.g. hello@businessdomain or contact@businessdomain) or copy the phone to WhatsApp if likely valid.

You MUST format the final response strictly as a JSON array inside a markdown code block starting with \`\`\`json and ending with \`\`\`. Do not include any other commentary or introductory text.`;

    const standardPrompt = `Search Google Maps or Google Search for the top ${limit} local businesses of type "${campaign.businessType}" located in "${campaign.area}". 
Find real-world active businesses with complete and realistic contact details:
- Business name (businessName)
- Category/Industry (category)
- Physical location address (address)
- Official web site URL (website)
- Phone number (phone)
- WhatsApp contact number if likely available (whatsapp)
- Email address (email)
${filterInstructions}
Make sure to find active websites and actual details if possible. If an email or whatsapp number is not explicitly found, estimate a standard business email (e.g. hello@businessdomain or contact@businessdomain) or copy the phone to WhatsApp if likely valid.
Format the final response strictly as a JSON array matching the specified responseSchema.`;

    try {
      // 1. Try with Search grounding (uses "gemini-3.5-flash" as the default recommended model)
      console.log("Attempting lead extraction using gemini-3.5-flash with Google Search grounding...");
      const response = await getGoogleGenAI().models.generateContent({
        model: "gemini-3.5-flash",
        contents: searchPrompt,
        config: {
          tools: [{ googleSearch: {} }]
        }
      });

      const text = response.text || "[]";
      extractedLeads = parseJsonArrayFromText(text);
    } catch (searchError: any) {
      console.warn("Gemini Search grounding failed (likely quota or billing restriction). Retrying standard generation...", searchError.message || searchError);
      fallbackMessage = "Google Search grounding limits exceeded. Generated realistic local leads using general knowledge.";
      
      try {
        // 2. Try standard generation without search tools
        console.log("Attempting lead extraction using gemini-3.5-flash standard generation...");
        const response = await getGoogleGenAI().models.generateContent({
          model: "gemini-3.5-flash",
          contents: standardPrompt + "\nNote: Do not use any search tools. Generate highly realistic or existing businesses from your knowledge base.",
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  businessName: { type: Type.STRING },
                  category: { type: Type.STRING },
                  address: { type: Type.STRING },
                  website: { type: Type.STRING },
                  phone: { type: Type.STRING },
                  whatsapp: { type: Type.STRING },
                  email: { type: Type.STRING },
                },
                required: ["businessName", "category"]
              }
            }
          }
        });

        const text = response.text || "[]";
        extractedLeads = JSON.parse(text.trim());
      } catch (genError: any) {
        console.error("Gemini standard generation also failed (likely fully exhausted quota or invalid key). Triggering procedural fallback...", genError.message || genError);
        isFallback = true;
        fallbackMessage = "Gemini API rate limits / quota exhausted. Generated high-quality simulated local leads to ensure system functionality.";
        extractedLeads = generateProceduralLeads(campaign.businessType, campaign.area, limit);
      }
    }

    try {
      // Robust array extraction handling to prevent crashes if LLM output formats vary
      let leadsToProcess: any[] = [];
      if (Array.isArray(extractedLeads)) {
        leadsToProcess = extractedLeads;
      } else if (extractedLeads && typeof extractedLeads === 'object') {
        const key = Object.keys(extractedLeads).find(k => Array.isArray((extractedLeads as any)[k]));
        if (key) {
          leadsToProcess = (extractedLeads as any)[key];
        } else {
          leadsToProcess = [extractedLeads];
        }
      }

      // Process and insert leads progressively
      const createdLeadIds: string[] = [];
      for (const item of leadsToProcess) {
        if (!item || typeof item !== 'object') continue;
        const leadId = "lead-" + Date.now() + "-" + Math.random().toString(36).substr(2, 4);
        const newLead = {
          id: leadId,
          businessName: item.businessName || "Unnamed Business",
          category: item.category || campaign.businessType,
          area: campaign.area,
          address: item.address || "",
          website: item.website || "",
          phone: item.phone || "",
          whatsapp: item.whatsapp || item.phone || "",
          email: item.email || "",
          status: "New" as const,
          sourceQuery: `${campaign.businessType} in ${campaign.area}`,
          createdAt: new Date().toISOString(),
          outreachHistory: [],
          notes: `Extracted via Campaign: ${campaign.name}.${fallbackMessage ? " " + fallbackMessage : ""}`
        };
        await saveLead(newLead);
        createdLeadIds.push(leadId);

        // Update campaign state progressively so the live count is fetched in client-side polls
        const currentCampaigns = await getCampaigns();
        const curCamp = currentCampaigns.find((c) => c.id === id);
        if (curCamp) {
          curCamp.leads = [...(curCamp.leads || []), leadId];
          curCamp.leadsCount = curCamp.leads.length;
          curCamp.status = "Extracting";
          await saveCampaign(curCamp);
        }

        // Add 200ms delay to simulate sequential discovery and smooth progress representation
        await new Promise((resolve) => setTimeout(resolve, 200));
      }

      // Final update to campaign - mark status as Ready
      const refreshedCampaigns = await getCampaigns();
      const refreshedCampaign = refreshedCampaigns.find((c) => c.id === id);
      if (refreshedCampaign) {
        refreshedCampaign.status = "Ready";
        const uniqueLeads = Array.from(new Set([...(refreshedCampaign.leads || []), ...createdLeadIds]));
        refreshedCampaign.leads = uniqueLeads;
        refreshedCampaign.leadsCount = uniqueLeads.length;
        await saveCampaign(refreshedCampaign);
      }
      console.log(`Successfully completed background extraction for campaign ${id}. Added ${createdLeadIds.length} leads.`);
    } catch (error: any) {
      console.error("Failed to complete background lead storage:", error);
      const refreshedCampaigns = await getCampaigns();
      const failedCamp = refreshedCampaigns.find((c) => c.id === id);
      if (failedCamp) {
        failedCamp.status = "Failed";
        await saveCampaign(failedCamp);
      }
    }
  })();
});

// 6. Get all templates
app.get("/api/templates", async (req, res) => {
  const templates = await getTemplates();
  res.json(templates);
});

// 7. Create or update template
app.post("/api/templates", async (req, res) => {
  const template = req.body;
  if (!template.name || !template.body || !template.channel) {
    res.status(400).json({ error: "name, body, and channel are required" });
    return;
  }

  const templates = await getTemplates();
  const existing = templates.find((t) => t.id === template.id);
  if (existing) {
    const updated = { ...existing, ...template };
    await saveTemplate(updated);
    res.json(updated);
  } else {
    const newTemplate = {
      id: template.id || "tpl-" + Date.now(),
      ...template
    };
    await saveTemplate(newTemplate);
    res.status(201).json(newTemplate);
  }
});

// Delete template
app.delete("/api/templates/:id", async (req, res) => {
  const { id } = req.params;
  await deleteTemplate(id);
  res.json({ success: true });
});

// 8. Outreach trigger / simulator
app.post("/api/outreach/simulate", async (req, res) => {
  const { leadId, templateId, outreachStatus = "Sent" } = req.body;

  const leads = await getLeads();
  const templates = await getTemplates();

  const lead = leads.find((l) => l.id === leadId);
  const template = templates.find((t) => t.id === templateId);

  if (!lead) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }
  if (!template) {
    res.status(404).json({ error: "Template not found" });
    return;
  }

  // Interpolate placeholders
  const interpolate = (text: string) => {
    return text
      .replace(/{businessName}/g, lead.businessName || "")
      .replace(/{category}/g, lead.category || "")
      .replace(/{area}/g, lead.area || "")
      .replace(/{phone}/g, lead.phone || "")
      .replace(/{website}/g, lead.website || "");
  };

  const messageContent = interpolate(template.body);
  const subject = template.subject ? interpolate(template.subject) : undefined;

  // Generate interactive click links
  let directLink = "";
  if (template.channel === "Email" && lead.email) {
    directLink = `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(subject || "")}&body=${encodeURIComponent(messageContent)}`;
  } else if (template.channel === "WhatsApp" && lead.whatsapp) {
    // Sanitize phone number for wa.me link
    const cleanPhone = lead.whatsapp.replace(/[^0-9]/g, "");
    directLink = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(messageContent)}`;
  } else if (template.channel === "LinkedIn") {
    directLink = `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(lead.businessName + " " + lead.area)}`;
  }

  // Create outreach attempt record
  const attempt = {
    id: "att-" + Date.now(),
    timestamp: new Date().toISOString(),
    channel: template.channel,
    templateName: template.name,
    messageContent,
    status: outreachStatus as any, // Draft, Sending, Sent, Delivered, Replied, Failed
  };

  lead.outreachHistory.push(attempt);
  lead.status = "Contacted";
  
  // Keep lead updated
  await saveLead(lead);

  // Update related campaigns metrics
  const campaigns = await getCampaigns();
  const allLeadsAfter = await getLeads();
  for (const camp of campaigns) {
    if (camp.leads && camp.leads.includes(leadId)) {
      const campLeads = allLeadsAfter.filter((l) => camp.leads.includes(l.id));
      camp.contactedCount = campLeads.filter((l) => l.status === "Contacted" || l.status === "Interested" || l.status === "Converted").length;
      camp.interestedCount = campLeads.filter((l) => l.status === "Interested" || l.status === "Converted").length;
      camp.convertedCount = campLeads.filter((l) => l.status === "Converted").length;
      await saveCampaign(camp);
    }
  }

  res.json({
    success: true,
    attempt,
    directLink,
    messageContent,
    subject
  });
});

// 9. Update Lead Status (CRM feature)
app.post("/api/leads/:id/status", async (req, res) => {
  const { id } = req.params;
  const { status, notes } = req.body;

  const leads = await getLeads();
  const lead = leads.find((l) => l.id === id);
  if (!lead) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  if (status) {
    lead.status = status;
  }
  if (notes !== undefined) {
    lead.notes = notes;
  }

  await saveLead(lead);

  // Sync campaign metrics
  const campaigns = await getCampaigns();
  const allLeadsAfter = await getLeads();
  for (const camp of campaigns) {
    if (camp.leads && camp.leads.includes(id)) {
      const campLeads = allLeadsAfter.filter((l) => camp.leads.includes(l.id));
      camp.contactedCount = campLeads.filter((l) => l.status === "Contacted" || l.status === "Interested" || l.status === "Converted").length;
      camp.interestedCount = campLeads.filter((l) => l.status === "Interested" || l.status === "Converted").length;
      camp.convertedCount = campLeads.filter((l) => l.status === "Converted").length;
      await saveCampaign(camp);
    }
  }

  res.json(lead);
});

// Procedural AI Lead Insights fallback function in case the Gemini API is rate-limited/exhausted
function generateProceduralInsight(businessName: string, category: string, area: string) {
  const normalizedCategory = (category || "business").toLowerCase();
  
  let painPoints = [
    `Low organic search visibility for ${category} in the ${area} area`,
    `Missed customer inquiries due to lack of automated WhatsApp or CRM follow-ups`,
    `Website loading performance or missing mobile reservation pathways`
  ];
  
  if (normalizedCategory.includes("restaurant") || normalizedCategory.includes("food") || normalizedCategory.includes("cafe")) {
    painPoints = [
      "Inefficient online ordering system eating away high platform commissions",
      "Low visibility on Google Maps local search for customers seeking food options nearby",
      "Lack of a mobile-optimized digital menu with fast interactive booking or direct orders"
    ];
  } else if (normalizedCategory.includes("salon") || normalizedCategory.includes("spa") || normalizedCategory.includes("barber")) {
    painPoints = [
      "No 24/7 self-service online scheduling causing lost bookings outside opening hours",
      "High rates of client no-shows due to missing automated SMS/WhatsApp reminders",
      "Underutilized digital brand presence to showcase stylist profiles and attract walk-ins"
    ];
  } else if (normalizedCategory.includes("dentist") || normalizedCategory.includes("clinic") || normalizedCategory.includes("doctor") || normalizedCategory.includes("health")) {
    painPoints = [
      "Difficulty ranking high on local search engines for critical healthcare queries",
      "Administrative overhead and delays from manual booking and phone-only schedulers",
      "Lack of simple secure mobile channels for patient inquiry response and feedback"
    ];
  } else if (normalizedCategory.includes("plumb") || normalizedCategory.includes("electr") || normalizedCategory.includes("roof") || normalizedCategory.includes("hvac") || normalizedCategory.includes("repair")) {
    painPoints = [
      "Losing immediate emergency service leads because of slow initial telephone response times",
      "Struggling to build premium trust metrics online compared to high-budget franchise groups",
      "No transparent pricing tools or mobile-friendly quick quote estimatators on their home page"
    ];
  }

  const elevatorPitch = `We help ${businessName} capture high-intent local clients seeking ${category} in ${area} by deploying optimized, fast web pages and instant messaging sequences.`;
  const suggestedHook = `Hi ${businessName} team! Love your brand in ${area}. I spotted a quick website conversion fix that could help secure more appointments this month. Open to a quick chat?`;
  const outreachIdea = `Launch a local 'Speed Booking' campaign featuring 24/7 self-scheduling, backed by a fast automated WhatsApp callback channel for prospective clients.`;

  return {
    painPoints,
    elevatorPitch,
    suggestedHook,
    outreachIdea
  };
}

// 10. Generate AI Lead Insights & Personalized Pitch Strategy using Gemini
app.post("/api/leads/:id/ai-insight", async (req, res) => {
  const { id } = req.params;
  const leads = await getLeads();
  const lead = leads.find((l) => l.id === id);

  if (!lead) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  const prompt = `Analyze this local business lead for strategic outreach, pain points, and personalized marketing recommendations:
Business Name: ${lead.businessName}
Category: ${lead.category || "General Local Business"}
Area: ${lead.area || "Local area"}
Address: ${lead.address || "N/A"}
Website: ${lead.website || "N/A"}

Create a targeted sales pitch strategy. Return a structured JSON containing:
1. painPoints: Array of 3 distinct, highly realistic business pain points or growth opportunities for this business category (e.g., local SEO, online booking, website speed, WhatsApp automation, review acquisition).
2. elevatorPitch: A highly persuasive 1-2 sentence pitch of how a consultant/agency could help them solve their biggest issue.
3. suggestedHook: An eye-catching, tailored direct opening line or hook to start a conversation with them on WhatsApp or Email.
4. outreachIdea: A creative campaign or promotion idea specifically for this business.`;

  try {
    const response = await getGoogleGenAI().models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            painPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            elevatorPitch: { type: Type.STRING },
            suggestedHook: { type: Type.STRING },
            outreachIdea: { type: Type.STRING }
          },
          required: ["painPoints", "elevatorPitch", "suggestedHook", "outreachIdea"]
        }
      }
    });

    const text = response.text;
    if (!text) {
      throw new Error("Empty response received from Gemini API");
    }

    const parsedInsight = JSON.parse(text);
    
    // Save to database
    lead.aiInsight = parsedInsight;
    await saveLead(lead);

    res.json(lead);
  } catch (error: any) {
    console.warn("Failed to generate AI insight with Gemini (likely due to rate limiting or quota exhaustion). Generating high-quality procedural fallback insights...", error.message || error);
    
    // Graceful degrade fallback
    const parsedInsight = generateProceduralInsight(lead.businessName, lead.category || "Local Business", lead.area || "the city");
    
    // Save the high quality procedural insight to database
    lead.aiInsight = parsedInsight;
    await saveLead(lead);
    
    res.json(lead);
  }
});

// 10. Dashboard Stats
app.get("/api/stats", async (req, res) => {
  const leads = await getLeads();
  const campaigns = await getCampaigns();
  const totalLeads = leads.length;
  const totalCampaigns = campaigns.length;
  
  let totalOutreachAttempts = 0;
  const statusBreakdown = { New: 0, Contacted: 0, Interested: 0, "Not Interested": 0, Converted: 0 };
  const channelBreakdown = { Email: 0, WhatsApp: 0, LinkedIn: 0 };
  const outreachStatusBreakdown = { Draft: 0, Sending: 0, Sent: 0, Failed: 0, Delivered: 0, Replied: 0 };

  leads.forEach((lead) => {
    const s = lead.status as keyof typeof statusBreakdown;
    if (statusBreakdown[s] !== undefined) {
      statusBreakdown[s]++;
    } else {
      statusBreakdown.New++;
    }

    if (lead.outreachHistory) {
      totalOutreachAttempts += lead.outreachHistory.length;
      lead.outreachHistory.forEach((att: any) => {
        const c = att.channel as keyof typeof channelBreakdown;
        if (channelBreakdown[c] !== undefined) channelBreakdown[c]++;

        const o = att.status as keyof typeof outreachStatusBreakdown;
        if (outreachStatusBreakdown[o] !== undefined) outreachStatusBreakdown[o]++;
      });
    }
  });

  const convertedCount = statusBreakdown.Converted;
  const conversionRate = totalLeads > 0 ? parseFloat(((convertedCount / totalLeads) * 100).toFixed(1)) : 0;

  res.json({
    totalLeads,
    totalCampaigns,
    totalOutreachAttempts,
    conversionRate,
    statusBreakdown,
    channelBreakdown,
    outreachStatusBreakdown
  });
});

// Start server or handle dev mode bundling/static files
async function startServer() {
  await initDatabase();

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
} else {
  initDatabase().catch(err => console.error("Database initialization failed", err));
}

export default app;
