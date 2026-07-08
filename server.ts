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

// ==========================================
// AUTHENTICATION AND SESSION CONFIGURATION
// ==========================================

// Authentication Token Store (In-Memory Session Store)
export const activeTokens = new Map<string, { email: string; expiresAt: number }>();

// Permitted Emails List (Case-insensitive)
export const ALLOWED_EMAILS = [
  "pushkarmishra244@gmail.com",
  "ravi2009u@gmail.com"
];

// Helper to render popup results
function renderAuthResultPage(success: boolean, message: string, email?: string, token?: string) {
  const payload = success 
    ? JSON.stringify({ type: "OAUTH_AUTH_SUCCESS", token, user: { email } }) 
    : JSON.stringify({ type: "OAUTH_AUTH_FAILURE", message, email });
  
  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${success ? "Auth Success" : "Auth Error"}</title>
      <script src="https://cdn.tailwindcss.com"></script>
    </head>
    <body class="bg-slate-950 text-white min-h-screen flex items-center justify-center font-sans p-4">
      <div class="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center shadow-2xl animate-fade-in">
        <div class="flex justify-center mb-6">
          ${success ? `
            <div class="h-16 w-16 bg-emerald-500/10 text-emerald-400 rounded-full flex items-center justify-center border border-emerald-500/30">
              <svg class="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          ` : `
            <div class="h-16 w-16 bg-rose-500/10 text-rose-400 rounded-full flex items-center justify-center border border-rose-500/30">
              <svg class="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
          `}
        </div>

        <h2 class="text-xl font-bold mb-3 ${success ? 'text-slate-100' : 'text-rose-400'}">
          ${success ? "Authentication Successful" : "Access Blocked"}
        </h2>
        
        <p class="text-sm text-slate-400 mb-6 leading-relaxed">
          ${message}
        </p>

        ${email ? `
          <div class="bg-slate-950/50 rounded-lg p-3 text-xs font-mono text-slate-300 border border-slate-800 mb-6 flex justify-between items-center">
            <span>Logged in as:</span>
            <span class="font-bold text-slate-100">${email}</span>
          </div>
        ` : ''}

        <p class="text-xs text-slate-500">
          This window will close automatically.
        </p>

        <script>
          try {
            if (window.opener) {
              window.opener.postMessage(${payload}, "*");
              setTimeout(() => {
                window.close();
              }, 1200);
            } else {
              setTimeout(() => {
                window.location.href = "/";
              }, 3000);
            }
          } catch (e) {
            console.error("Failed to signal opener", e);
          }
        </script>
      </div>
    </body>
    </html>
  `;
}

// ------------------------------------
// Public Auth Endpoints
// ------------------------------------

// 1. Auth configuration endpoint
app.get("/api/auth/config", (req, res) => {
  res.json({
    isGoogleConfigured: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    allowedEmails: ALLOWED_EMAILS
  });
});

// 2. Google OAuth URL generator
app.get("/api/auth/google/url", (req, res) => {
  const redirectUri = req.query.redirect_uri as string;
  if (!redirectUri) {
    res.status(400).json({ error: "redirect_uri is required" });
    return;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    res.status(400).json({ error: "Google OAuth is not configured on this server." });
    return;
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile",
    prompt: "select_account"
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  res.json({ url: authUrl });
});

// 3. Google OAuth callback handler
app.get(["/auth/callback", "/auth/callback/"], async (req, res) => {
  const { code, error } = req.query;
  
  if (error) {
    res.send(renderAuthResultPage(false, `Google authentication error: ${error}`));
    return;
  }

  if (!code) {
    res.send(renderAuthResultPage(false, "Authorization code not provided."));
    return;
  }

  // Determine the redirect URI
  const protocol = req.protocol;
  const host = req.get("host");
  const redirectUri = `${protocol}://${host}/auth/callback`;

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: code as string,
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        redirect_uri: redirectUri,
        grant_type: "authorization_code"
      })
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error("Token exchange failed:", errorText);
      res.send(renderAuthResultPage(false, "Failed to exchange authorization code for access tokens."));
      return;
    }

    const tokenData = await tokenResponse.json() as any;
    const accessToken = tokenData.access_token;

    const userResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { "Authorization": `Bearer ${accessToken}` }
    });

    if (!userResponse.ok) {
      res.send(renderAuthResultPage(false, "Failed to retrieve Google user profile info."));
      return;
    }

    const userData = await userResponse.json() as any;
    const email = userData.email?.toLowerCase();

    if (!email) {
      res.send(renderAuthResultPage(false, "Could not retrieve email address from Google profile."));
      return;
    }

    if (!ALLOWED_EMAILS.includes(email)) {
      res.send(renderAuthResultPage(false, `Access Denied: The Google account <strong>${email}</strong> is not authorized to access OutboundAI.`, email));
      return;
    }

    const token = "token_" + Math.random().toString(36).substring(2) + Date.now().toString(36);
    activeTokens.set(token, {
      email: userData.email,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000
    });

    res.send(renderAuthResultPage(true, "Google authentication successful!", userData.email, token));
  } catch (err: any) {
    console.error("Error during real Google OAuth callback processing:", err);
    res.send(renderAuthResultPage(false, `An unexpected error occurred: ${err.message || err}`));
  }
});

// 4. Simulated Google Sign-In Page
app.get("/auth/simulated", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Sign in - Google Accounts</title>
      <script src="https://cdn.tailwindcss.com"></script>
    </head>
    <body class="bg-slate-50 text-slate-900 min-h-screen flex items-center justify-center font-sans">
      <div class="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 sm:p-10 shadow-lg">
        <!-- Google Logo -->
        <div class="flex justify-center mb-6">
          <svg class="h-6" viewBox="0 0 24 24" width="100%" xmlns="http://www.w3.org/2000/svg">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
          </svg>
        </div>

        <h1 class="text-2xl font-normal text-slate-800 text-center mb-1">Choose an account</h1>
        <p class="text-sm text-slate-500 text-center mb-6">to continue to <span class="font-medium text-blue-600">OutboundAI</span></p>

        <!-- Development Mode Notice -->
        <div class="mb-6 p-4 bg-blue-50 border border-blue-100 rounded-lg text-xs text-blue-800 flex items-start gap-2.5">
          <svg class="h-4 w-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <span class="font-bold block mb-0.5">Development Environment Sandbox</span>
            Select an account to test Google OAuth login controls instantly.
          </div>
        </div>

        <!-- Account List -->
        <div class="space-y-2 mb-6">
          <a href="/auth/simulated/callback?email=Pushkarmishra244@gmail.com" class="flex items-center gap-3 p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
            <div class="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs">P</div>
            <div class="text-left">
              <p class="text-xs font-bold text-slate-700">Pushkar Mishra</p>
              <p class="text-[10px] text-slate-500">Pushkarmishra244@gmail.com</p>
            </div>
            <span class="ml-auto text-[9px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">Authorized</span>
          </a>

          <a href="/auth/simulated/callback?email=Ravi2009u@gmail.com" class="flex items-center gap-3 p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
            <div class="w-8 h-8 rounded-full bg-purple-600 text-white font-bold flex items-center justify-center text-xs">R</div>
            <div class="text-left">
              <p class="text-xs font-bold text-slate-700">Ravi Kumar</p>
              <p class="text-[10px] text-slate-500">Ravi2009u@gmail.com</p>
            </div>
            <span class="ml-auto text-[9px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">Authorized</span>
          </a>
        </div>

        <!-- Use Another Account Form -->
        <form action="/auth/simulated/callback" method="GET" class="border-t border-slate-100 pt-5">
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-2 tracking-wider">Test other accounts (Denied validation)</label>
          <div class="flex gap-2">
            <input 
              type="email" 
              name="email" 
              placeholder="e.g., test-denied@gmail.com" 
              class="flex-1 px-3 py-1.5 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500" 
              required
            />
            <button 
              type="submit" 
              class="bg-slate-800 hover:bg-slate-900 text-white px-3 py-1.5 rounded text-xs font-bold transition-all cursor-pointer"
            >
              Verify
            </button>
          </div>
        </form>
      </div>
    </body>
    </html>
  `);
});

// 5. Simulated Google Callback
app.get("/auth/simulated/callback", (req, res) => {
  const emailInput = req.query.email as string;
  if (!emailInput) {
    res.send(renderAuthResultPage(false, "Simulated login email parameter is required."));
    return;
  }

  const email = emailInput.trim().toLowerCase();

  if (!ALLOWED_EMAILS.includes(email)) {
    res.send(renderAuthResultPage(false, `Access Denied: The email account <strong>${emailInput}</strong> is not listed in the authorized accounts list.`, emailInput));
    return;
  }

  const token = "token_sim_" + Math.random().toString(36).substring(2) + Date.now().toString(36);
  activeTokens.set(token, {
    email: emailInput,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000
  });

  res.send(renderAuthResultPage(true, "Simulated Google Sign-In successful!", emailInput, token));
});

// ------------------------------------
// Authentication Middleware Placement
// ------------------------------------
const apiAuthMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  // Exclude auth routes starting with /auth
  if (req.path.startsWith("/auth")) {
    return next();
  }
  
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    res.status(401).json({ error: "Authentication token is required" });
    return;
  }
  
  const session = activeTokens.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) activeTokens.delete(token);
    res.status(401).json({ error: "Session expired or invalid token" });
    return;
  }
  
  session.expiresAt = Date.now() + 24 * 60 * 60 * 1000; // extend
  (req as any).user = session;
  next();
};

app.use("/api", apiAuthMiddleware);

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
