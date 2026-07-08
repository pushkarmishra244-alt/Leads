import { useState, useEffect } from "react";
import { Campaign, Lead, MessageTemplate, DashboardStats } from "./types";
import Dashboard from "./components/Dashboard";
import LeadExtractor from "./components/LeadExtractor";
import CrmPortal from "./components/CrmPortal";
import TemplateManager from "./components/TemplateManager";
import LoginPage from "./components/LoginPage";
import { 
  Users, Layers, Send, FileText, LayoutDashboard, Plus, 
  MapPin, Phone, Mail, Link as LinkIcon, Loader2, RefreshCw, Sparkles,
  ChevronDown, User, Settings, Shield, Bell, Check, LogOut
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function App() {
  // Authentication states
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("outbound_token"));
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(() => localStorage.getItem("outbound_email"));

  // Log in and out handlers
  const handleLoginSuccess = (newToken: string, email: string) => {
    localStorage.setItem("outbound_token", newToken);
    localStorage.setItem("outbound_email", email);
    setToken(newToken);
    setCurrentUserEmail(email);
  };

  const handleLogout = () => {
    localStorage.removeItem("outbound_token");
    localStorage.removeItem("outbound_email");
    setToken(null);
    setCurrentUserEmail(null);
    setShowProfileDropdown(false);
  };

  // Authenticated fetch wrapper to include bearer token
  const authFetch = (url: string, options: RequestInit = {}) => {
    const headers = new Headers(options.headers || {});
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(url, { ...options, headers });
  };

  // Helper to parse user details
  const getUsernameFromEmail = (email: string | null) => {
    if (!email) return "Lead Specialist";
    const namePart = email.split("@")[0];
    if (namePart.toLowerCase().startsWith("pushkar")) return "Pushkar Mishra";
    if (namePart.toLowerCase().startsWith("ravi")) return "Ravi Kumar";
    return namePart.charAt(0).toUpperCase() + namePart.slice(1);
  };

  const userDisplayName = getUsernameFromEmail(currentUserEmail);
  const userInitials = userDisplayName.charAt(0).toUpperCase();

  // Navigation active tab
  const [activeTab, setActiveTab] = useState<'dashboard' | 'extractor' | 'crm' | 'templates'>('dashboard');

  // Core App states
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);

  // App loader states
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [campaignLoadingStates, setCampaignLoadingStates] = useState<Record<string, boolean>>({});

  // Manual Lead Creation states
  const [showAddLead, setShowAddLead] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualCategory, setManualCategory] = useState("");
  const [manualArea, setManualArea] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [manualWebsite, setManualWebsite] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [addingLead, setAddingLead] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);

  // Fetch all states from backend Express server
  const fetchAllData = async (showLoadingSpinner = false) => {
    if (showLoadingSpinner) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    try {
      console.log("[OutboundAI] Fetching leads...");
      const leadsRes = await authFetch("/api/leads").then((r) => {
        if (!r.ok) throw new Error(`Leads fetch failed with status ${r.status}`);
        return r.json();
      }).catch(err => {
        console.error("[OutboundAI] Leads json parse or fetch failed:", err);
        throw err;
      });

      console.log("[OutboundAI] Fetching campaigns...");
      const campaignsRes = await authFetch("/api/campaigns").then((r) => {
        if (!r.ok) throw new Error(`Campaigns fetch failed with status ${r.status}`);
        return r.json();
      }).catch(err => {
        console.error("[OutboundAI] Campaigns json parse or fetch failed:", err);
        throw err;
      });

      console.log("[OutboundAI] Fetching templates...");
      const templatesRes = await authFetch("/api/templates").then((r) => {
        if (!r.ok) throw new Error(`Templates fetch failed with status ${r.status}`);
        return r.json();
      }).catch(err => {
        console.error("[OutboundAI] Templates json parse or fetch failed:", err);
        throw err;
      });

      console.log("[OutboundAI] Fetching stats...");
      const statsRes = await authFetch("/api/stats").then((r) => {
        if (!r.ok) throw new Error(`Stats fetch failed with status ${r.status}`);
        return r.json();
      }).catch(err => {
        console.error("[OutboundAI] Stats json parse or fetch failed:", err);
        throw err;
      });

      console.log("[OutboundAI] Setting leads state...");
      try {
        setLeads(leadsRes);
      } catch (err: any) {
        console.error("[OutboundAI] Error inside setLeads:", err, err.stack);
        throw err;
      }

      console.log("[OutboundAI] Setting campaigns state...");
      try {
        setCampaigns(campaignsRes);
      } catch (err: any) {
        console.error("[OutboundAI] Error inside setCampaigns:", err, err.stack);
        throw err;
      }

      console.log("[OutboundAI] Setting templates state...");
      try {
        setTemplates(templatesRes);
      } catch (err: any) {
        console.error("[OutboundAI] Error inside setTemplates:", err, err.stack);
        throw err;
      }

      console.log("[OutboundAI] Setting stats state...");
      try {
        setStats(statsRes);
      } catch (err: any) {
        console.error("[OutboundAI] Error inside setStats:", err, err.stack);
        throw err;
      }

    } catch (e: any) {
      console.error("Failed to load application data from API:", e?.message || e, e?.stack);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchAllData(true);
    }
  }, [token]);

  // Poll for background extraction status updates if any campaign is actively extracting
  useEffect(() => {
    const hasActiveExtraction = campaigns.some((c) => c.status === "Extracting");
    if (!hasActiveExtraction) return;

    const interval = setInterval(() => {
      fetchAllData(false);
    }, 3000);

    return () => clearInterval(interval);
  }, [campaigns]);

  // Handlers for Lead CRM Portals
  const handleUpdateLeadStatus = async (leadId: string, status: Lead['status'], notes?: string) => {
    try {
      const response = await authFetch(`/api/leads/${leadId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, notes })
      });
      if (response.ok) {
        // Sync local leads state
        const updatedLead = await response.json();
        setLeads((prev) => prev.map((l) => (l.id === leadId ? updatedLead : l)));
        // Refresh statistics
        await fetchAllData(false);
      }
    } catch (e) {
      console.error("Error updating lead status:", e);
    }
  };

  // Triggering the campaign search extractor (Google Search Grounding)
  const handleTriggerExtraction = async (campaignId: string) => {
    setCampaignLoadingStates((prev) => ({ ...prev, [campaignId]: true }));
    // Optimistic status update
    setCampaigns((prev) => prev.map((c) => c.id === campaignId ? { ...c, status: "Extracting" } : c));
    
    try {
      const response = await authFetch(`/api/campaigns/${campaignId}/extract`, {
        method: "POST"
      });
      if (!response.ok) {
        throw new Error("Lead extraction failed. Check API configuration.");
      }
      // Re-fetch all data to grab newly extracted leads
      await fetchAllData(false);
    } catch (e) {
      console.error("Error running campaign extraction:", e);
      setCampaigns((prev) => prev.map((c) => c.id === campaignId ? { ...c, status: "Failed" } : c));
    } finally {
      setCampaignLoadingStates((prev) => ({ ...prev, [campaignId]: false }));
    }
  };

  // Add new Prospecting Campaign
  const handleAddCampaign = async (
    name: string, 
    businessType: string, 
    area: string, 
    leadsLimit?: number,
    requiresEmail?: boolean,
    requiresWebsite?: boolean,
    requiresWhatsapp?: boolean
  ) => {
    try {
      const response = await authFetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          name, 
          businessType, 
          area, 
          leadsLimit,
          requiresEmail,
          requiresWebsite,
          requiresWhatsapp
        })
      });
      if (response.ok) {
        const newCampaign = await response.json();
        setCampaigns((prev) => [newCampaign, ...prev]);
        await fetchAllData(false);
        return newCampaign;
      }
    } catch (e) {
      console.error("Error creating prospecting campaign:", e);
    }
    return null;
  };

  // Delete prospecting campaign
  const handleDeleteCampaign = async (id: string) => {
    try {
      const response = await authFetch(`/api/campaigns/${id}`, {
        method: "DELETE"
      });
      if (response.ok) {
        setCampaigns((prev) => prev.filter((c) => c.id !== id));
        await fetchAllData(false);
        return true;
      }
    } catch (e) {
      console.error("Error deleting campaign:", e);
    }
    return false;
  };

  // Delete dynamic lead/prospect
  const handleDeleteLead = async (id: string) => {
    try {
      const response = await authFetch(`/api/leads/${id}`, {
        method: "DELETE"
      });
      if (response.ok) {
        setLeads((prev) => prev.filter((l) => l.id !== id));
        await fetchAllData(false);
        return true;
      }
    } catch (e) {
      console.error("Error deleting lead:", e);
    }
    return false;
  };

  // Add outreach template
  const handleAddTemplate = async (templateData: Omit<MessageTemplate, 'id'> & { id?: string }) => {
    try {
      const response = await authFetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(templateData)
      });
      if (response.ok) {
        await fetchAllData(false);
      }
    } catch (e) {
      console.error("Error creating outreach template:", e);
    }
  };

  // Delete template
  const handleDeleteTemplate = async (templateId: string) => {
    try {
      const response = await authFetch(`/api/templates/${templateId}`, {
        method: "DELETE"
      });
      if (response.ok) {
        await fetchAllData(false);
      }
    } catch (e) {
      console.error("Error deleting template:", e);
    }
  };

  // Outreach Simulator trigger (Returns target URL links)
  const handleTriggerOutreach = async (leadId: string, templateId: string, status: string) => {
    try {
      const response = await authFetch("/api/outreach/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, templateId, outreachStatus: status })
      });
      if (response.ok) {
        const result = await response.json();
        return result;
      }
    } catch (e) {
      console.error("Error simulating outreach trigger:", e);
    }
    return null;
  };

  // Add Manual Custom Lead
  const handleAddManualLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName) return;
    setAddingLead(true);
    try {
      const response = await authFetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: manualName,
          category: manualCategory || "Custom Prospect",
          area: manualArea || "Unknown Location",
          address: manualAddress,
          website: manualWebsite,
          phone: manualPhone,
          whatsapp: manualPhone,
          email: manualEmail
        })
      });

      if (response.ok) {
        // Clear manual inputs
        setManualName("");
        setManualCategory("");
        setManualArea("");
        setManualAddress("");
        setManualWebsite("");
        setManualPhone("");
        setManualEmail("");
        setShowAddLead(false);
        await fetchAllData(false);
      }
    } catch (e) {
      console.error("Error adding manual lead:", e);
    } finally {
      setAddingLead(false);
    }
  };

  if (!token) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900 overflow-hidden" id="app-root">
      
      {/* Sidebar - Desktop Only */}
      <aside className="hidden md:flex w-64 bg-slate-900 text-white flex-col shrink-0" id="app-sidebar">
        <div className="p-6 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-600/20">
              <Sparkles className="h-5 w-5 text-white fill-blue-200/50" />
            </div>
            <div>
              <span className="font-bold text-slate-100 tracking-tight text-sm sm:text-base block">OutboundAI v2.1</span>
              <span className="text-[9px] uppercase tracking-wider font-extrabold text-blue-400 block leading-none mt-0.5">Intelligence Suite</span>
            </div>
          </div>
        </div>

        {/* Master Tab switcher Sidebar Menu */}
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {[
            { id: 'dashboard', label: 'Command Center', icon: LayoutDashboard },
            { id: 'extractor', label: 'AI Prospector', icon: Layers },
            { id: 'crm', label: 'Lead CRM', icon: Users },
            { id: 'templates', label: 'Message Templates', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer text-left ${
                  isActive 
                    ? "bg-slate-800 text-white font-semibold" 
                    : "text-slate-400 hover:text-white hover:bg-slate-800/50"
                }`}
                id={`nav-tab-${tab.id}`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Agency Info Footer */}
        <div className="p-6 border-t border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white font-bold text-sm shadow-md shadow-blue-500/20 border border-blue-400/20">
              {userInitials}
            </div>
            <div className="text-xs">
              <p className="font-semibold text-slate-100">{userDisplayName}</p>
              <p className="text-blue-400 font-semibold flex items-center gap-1 text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                Lead Specialist
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Panel Content Workspace */}
      <div className="flex-grow flex flex-col min-w-0 overflow-hidden" id="main-panel">
        
        {/* Dynamic header panel */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 md:px-8 flex items-center justify-between shadow-sm shrink-0">
          <div className="flex items-center gap-3">
            {/* Mobile indicator layout */}
            <div className="md:hidden flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
                <Sparkles className="h-4.5 w-4.5 text-white" />
              </div>
              <span className="font-bold text-slate-900 text-sm tracking-tight">OutboundAI</span>
            </div>
            
            <h2 className="hidden md:block text-lg font-semibold text-slate-800">
              {activeTab === 'dashboard' && 'Outreach Performance Dashboard'}
              {activeTab === 'extractor' && 'Lead Extractor & Campaigns'}
              {activeTab === 'crm' && 'Lead CRM Portal & Pipeline'}
              {activeTab === 'templates' && 'Message Template Builder'}
            </h2>
          </div>

          <div className="flex items-center gap-2 md:gap-4">
            <span className="hidden md:flex items-center gap-2 text-xs font-medium text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span> 
              Automation Running
            </span>
            
            <button
              onClick={() => setShowAddLead(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white p-2 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all active:scale-95 cursor-pointer shadow-sm flex items-center gap-1.5 shrink-0"
              id="btn-add-manual-lead"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Prospect</span>
            </button>

            {/* Manu Profile Dropdown Widget */}
            <div className="relative shrink-0" id="profile-dropdown-container">
              <button
                onClick={() => setShowProfileDropdown(!showProfileDropdown)}
                className="flex items-center gap-1.5 sm:gap-2.5 p-1 sm:p-1.5 sm:pr-3 hover:bg-slate-50 border border-slate-200 rounded-full transition-all cursor-pointer active:scale-95 shrink-0"
                id="btn-header-profile"
                title={`View ${userDisplayName}'s active workspace session`}
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white font-bold text-sm shadow-md shadow-blue-500/15 border border-blue-400/15 shrink-0">
                  {userInitials}
                </div>
                <div className="hidden lg:block text-left text-xs shrink-0">
                  <p className="font-semibold text-slate-800 leading-tight">{userDisplayName}</p>
                  <p className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">Lead Specialist</p>
                </div>
                <ChevronDown className={`hidden sm:block h-4 w-4 text-slate-400 transition-transform duration-200 ${showProfileDropdown ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {showProfileDropdown && (
                  <>
                    {/* Backdrop to close */}
                    <div 
                      className="fixed inset-0 z-40" 
                      onClick={() => setShowProfileDropdown(false)}
                    />
                    
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-4 z-50 space-y-4 text-left"
                    >
                      {/* Dropdown Header */}
                      <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white font-bold text-base shadow-sm">
                          {userInitials}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-slate-800">{userDisplayName}</h4>
                          <p className="text-[10px] text-slate-400 font-medium">{currentUserEmail}</p>
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded mt-1 border border-emerald-100">
                            <span className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
                            Active Lead Specialist Session
                          </span>
                        </div>
                      </div>

                      {/* Dropdown Stats Grid */}
                      <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <div className="text-center">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Leads</span>
                          <span className="text-sm font-bold text-slate-800">{leads.length}</span>
                        </div>
                        <div className="text-center border-x border-slate-200">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Campaigns</span>
                          <span className="text-sm font-bold text-slate-800">{campaigns.length}</span>
                        </div>
                        <div className="text-center">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Templates</span>
                          <span className="text-sm font-bold text-slate-800">{templates.length}</span>
                        </div>
                      </div>

                      {/* Dropdown Navigation Actions */}
                      <div className="space-y-1 text-xs">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 py-1">Quick Navigate</div>
                        <button
                          onClick={() => {
                            setActiveTab('dashboard');
                            setShowProfileDropdown(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          <span className="font-medium">Command Center</span>
                          <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">Primary</span>
                        </button>
                        <button
                          onClick={() => {
                            setActiveTab('crm');
                            setShowProfileDropdown(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          <span className="font-medium">CRM Pipeline</span>
                          <span className="text-[10px] font-semibold text-purple-600 bg-purple-50 px-2 py-0.5 rounded-full">Interactive</span>
                        </button>
                      </div>

                      {/* Quick System Diagnostics */}
                      <div className="pt-3 border-t border-slate-100 text-[10px] text-slate-400 space-y-1">
                        <div className="flex items-center justify-between">
                          <span>Connection Quality</span>
                          <span className="font-bold text-emerald-500">Excellent (12ms)</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>API Engines</span>
                          <span className="font-bold text-slate-600">Gemini-3.5-Flash</span>
                        </div>
                      </div>

                      {/* Sign Out Action */}
                      <div className="pt-2 border-t border-slate-100">
                        <button
                          onClick={handleLogout}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer font-semibold text-xs"
                          id="btn-logout"
                        >
                          <span>Sign Out of Session</span>
                          <LogOut className="h-4 w-4" />
                        </button>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

          </div>
        </header>

        {/* Small screen navigation links */}
        <div className="md:hidden flex items-center justify-around border-b border-slate-200 bg-white h-11 text-xxs font-bold shrink-0">
          {[
            { id: 'dashboard', label: 'Stats', icon: LayoutDashboard },
            { id: 'extractor', label: 'Extractor', icon: Layers },
            { id: 'crm', label: 'CRM', icon: Users },
            { id: 'templates', label: 'Templates', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-slate-500 cursor-pointer ${
                  isActive ? "text-blue-600 bg-blue-50" : "hover:text-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable primary content */}
        <main className="flex-grow overflow-y-auto bg-slate-50 p-6 md:p-8">
          {loading ? (
            <div className="h-[60vh] w-full flex flex-col items-center justify-center text-slate-400 gap-4">
              <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
              <p className="text-sm font-semibold text-slate-600">Booting OutboundAI Suite...</p>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              {activeTab === 'dashboard' && stats && (
                <Dashboard 
                  onRefresh={() => fetchAllData(false)} 
                  stats={stats} 
                  loading={loading || refreshing} 
                />
              )}
              {activeTab === 'extractor' && (
                <LeadExtractor
                  campaigns={campaigns}
                  leads={leads}
                  onAddCampaign={handleAddCampaign}
                  onTriggerExtraction={handleTriggerExtraction}
                  onDeleteCampaign={handleDeleteCampaign}
                  loadingCampaigns={campaignLoadingStates}
                  onRefresh={() => fetchAllData(false)}
                  refreshing={refreshing}
                />
              )}
              {activeTab === 'crm' && (
                <CrmPortal
                  leads={leads}
                  templates={templates}
                  campaigns={campaigns}
                  onUpdateLeadStatus={handleUpdateLeadStatus}
                  onTriggerOutreach={handleTriggerOutreach}
                  refreshStats={() => fetchAllData(false)}
                  onAddManualLead={() => setShowAddLead(true)}
                  onDeleteLead={handleDeleteLead}
                  refreshing={refreshing}
                />
              )}
              {activeTab === 'templates' && (
                <TemplateManager
                  templates={templates}
                  onAddTemplate={handleAddTemplate}
                  onDeleteTemplate={handleDeleteTemplate}
                />
              )}
            </motion.div>
          )}
        </main>
      </div>

      {/* Slide-over / Modal for Adding Manual Leads */}
      <AnimatePresence>
        {showAddLead && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl p-6 border border-slate-200 max-w-lg w-full shadow-lg space-y-5"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Add Deal Prospect</h3>
                  <p className="text-xs text-slate-400">Input custom enterprise target straight into lead CRM pipeline</p>
                </div>
                <button 
                  onClick={() => setShowAddLead(false)}
                  className="text-slate-400 hover:text-slate-600 text-sm cursor-pointer font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddManualLead} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Business / Company Name</label>
                    <input
                      type="text"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="e.g., Summit Legal Corp"
                      className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Industry / Niche</label>
                    <input
                      type="text"
                      value={manualCategory}
                      onChange={(e) => setManualCategory(e.target.value)}
                      placeholder="e.g., Legal Counsel"
                      className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Prospect Location / City</label>
                    <input
                      type="text"
                      value={manualArea}
                      onChange={(e) => setManualArea(e.target.value)}
                      placeholder="e.g., Dallas, TX"
                      className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Company Website</label>
                    <input
                      type="text"
                      value={manualWebsite}
                      onChange={(e) => setManualWebsite(e.target.value)}
                      placeholder="e.g., www.summitlaw.com"
                      className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Primary Email</label>
                    <input
                      type="email"
                      value={manualEmail}
                      onChange={(e) => setManualEmail(e.target.value)}
                      placeholder="e.g., partner@summitlaw.com"
                      className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Phone / WhatsApp</label>
                    <input
                      type="text"
                      value={manualPhone}
                      onChange={(e) => setManualPhone(e.target.value)}
                      placeholder="e.g., +15550192"
                      className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Physical Address</label>
                  <input
                    type="text"
                    value={manualAddress}
                    onChange={(e) => setManualAddress(e.target.value)}
                    placeholder="e.g., 401 Commerce St, Dallas, TX"
                    className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddLead(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 rounded"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addingLead}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded transition-all shadow-sm cursor-pointer active:scale-95 disabled:opacity-50"
                    id="btn-manual-lead-submit"
                  >
                    {addingLead ? "Adding..." : "Add to CRM"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
