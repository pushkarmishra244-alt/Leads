import { useState, useEffect, useRef } from "react";
import { Campaign, Lead } from "../types";
import { 
  Plus, Search, MapPin, Layers, Play, Check, AlertCircle, 
  Loader2, ArrowRight, ExternalLink, Mail, Phone, Heart, RefreshCw, Trash2, Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface LeadExtractorProps {
  campaigns: Campaign[];
  leads: Lead[];
  onAddCampaign: (
    name: string, 
    businessType: string, 
    area: string, 
    leadsLimit?: number,
    requiresEmail?: boolean,
    requiresWebsite?: boolean,
    requiresWhatsapp?: boolean
  ) => Promise<Campaign | null>;
  onTriggerExtraction: (campaignId: string) => Promise<void>;
  onDeleteCampaign?: (campaignId: string) => Promise<boolean>;
  loadingCampaigns: Record<string, boolean>;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export default function LeadExtractor({ 
  campaigns, 
  leads, 
  onAddCampaign, 
  onTriggerExtraction,
  onDeleteCampaign,
  loadingCampaigns,
  onRefresh,
  refreshing = false
}: LeadExtractorProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [area, setArea] = useState("");
  const [leadsLimit, setLeadsLimit] = useState<number>(25);
  const [requiresEmail, setRequiresEmail] = useState(false);
  const [requiresWebsite, setRequiresWebsite] = useState(false);
  const [requiresWhatsapp, setRequiresWhatsapp] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Autocomplete states for location
  const [areaSuggestions, setAreaSuggestions] = useState<{ display_name: string }[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const isSelectingSuggestionRef = useRef(false);

  const autocompleteRef = useRef<HTMLDivElement>(null);

  // Fetch location suggestions using free, CORS-supported OpenStreetMap Nominatim API
  useEffect(() => {
    if (!area.trim() || area.length < 3 || isSelectingSuggestionRef.current) {
      setAreaSuggestions([]);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
            area
          )}&limit=5`
        );
        if (res.ok) {
          const data = await res.json();
          const items = data.map((item: any) => ({
            display_name: item.display_name,
          }));
          setAreaSuggestions(items);
          setShowSuggestions(true);
        }
      } catch (err) {
        console.error("Error fetching location suggestions:", err);
      } finally {
        setLoadingSuggestions(false);
      }
    }, 450);

    return () => clearTimeout(delayDebounceFn);
  }, [area]);

  // Click outside suggestions dropdown listener
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (autocompleteRef.current && !autocompleteRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSelectSuggestion = (value: string) => {
    isSelectingSuggestionRef.current = true;
    setArea(value);
    setAreaSuggestions([]);
    setShowSuggestions(false);
    setTimeout(() => {
      isSelectingSuggestionRef.current = false;
    }, 800);
  };
  
  // Track selected campaign to inspect its leads
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [campToDelete, setCampToDelete] = useState<{ id: string; name: string } | null>(null);

  const selectedCampaign = campaigns.find(c => c.id === selectedCampaignId);
  const campaignLeads = selectedCampaign 
    ? leads.filter(l => selectedCampaign.leads && selectedCampaign.leads.includes(l.id))
    : [];

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !businessType || !area) {
      setError("Please fill out all fields.");
      return;
    }
    setError(null);
    setAdding(true);
    try {
      const camp = await onAddCampaign(
        name, 
        businessType, 
        area, 
        leadsLimit,
        requiresEmail,
        requiresWebsite,
        requiresWhatsapp
      );
      if (camp) {
        setName("");
        setBusinessType("");
        setArea("");
        setLeadsLimit(25);
        setRequiresEmail(false);
        setRequiresWebsite(false);
        setRequiresWhatsapp(false);
        setShowAddModal(false);
        // Automatically select the new campaign
        setSelectedCampaignId(camp.id);
      }
    } catch (err: any) {
      setError(err.message || "Failed to create campaign");
    } finally {
      setAdding(false);
    }
  };

  const handleRunCampaign = async (campaignId: string) => {
    await onTriggerExtraction(campaignId);
  };

  const handleDeleteClick = (campaignId: string, campaignName: string) => {
    setCampToDelete({ id: campaignId, name: campaignName });
  };

  const handleConfirmDeleteCampaign = async () => {
    if (campToDelete && onDeleteCampaign) {
      const success = await onDeleteCampaign(campToDelete.id);
      if (success) {
        setSelectedCampaignId(null);
      }
    }
    setCampToDelete(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="extractor-tab">
      
      {/* Campaigns Listing Panel */}
      <div className="lg:col-span-1 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Prospecting Campaigns</h2>
            <p className="text-xs text-slate-400">Target industries by geographical area</p>
          </div>
          <div className="flex items-center gap-2">
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={refreshing}
                className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-all shadow-sm cursor-pointer active:scale-95 disabled:opacity-50"
                title="Refresh Campaigns"
                id="btn-refresh-campaigns"
              >
                <RefreshCw className={`h-5 w-5 ${refreshing ? "animate-spin text-blue-600" : ""}`} />
              </button>
            )}
            <button
              onClick={() => setShowAddModal(true)}
              className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm cursor-pointer"
              title="Create New Campaign"
              id="btn-new-campaign"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        {campaigns.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center text-slate-400 bg-white">
            <Layers className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">No campaigns created yet</p>
            <p className="text-xs text-slate-400 mt-1">Create a prospecting query to extract leads with Google Search Grounding.</p>
            <button
              onClick={() => setShowAddModal(true)}
              className="mt-4 px-4 py-2 text-xs font-medium bg-blue-50 text-blue-700 rounded hover:bg-blue-100 transition-colors"
              id="btn-create-first-campaign"
            >
              Start First Campaign
            </button>
          </div>
        ) : (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
            {campaigns.map((camp) => {
              const isSelected = selectedCampaignId === camp.id;
              const isExtracting = loadingCampaigns[camp.id] || camp.status === "Extracting";
              
              return (
                <div
                  key={camp.id}
                  onClick={() => setSelectedCampaignId(camp.id)}
                  className={`border rounded-xl p-5 bg-white transition-all shadow-sm ${
                    isSelected 
                      ? "ring-2 ring-blue-500 border-blue-200" 
                      : "border-slate-200 hover:border-slate-300 cursor-pointer"
                  } ${isExtracting && !isSelected ? "border-amber-200/60" : ""}`}
                  id={`campaign-card-${camp.id}`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-900 text-base">{camp.name}</h3>
                      <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500 font-medium">
                        <span className="flex items-center gap-0.5"><Search className="h-3 w-3" /> {camp.businessType}</span>
                        <span className="text-slate-300">•</span>
                        <span className="flex items-center gap-0.5"><MapPin className="h-3 w-3" /> {camp.area}</span>
                      </div>
                    </div>
                    
                    {/* Status Badge */}
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                      camp.status === "Ready" 
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-100" 
                        : camp.status === "Extracting"
                        ? "bg-amber-50 text-amber-700 border border-amber-100 animate-pulse"
                        : camp.status === "Failed"
                        ? "bg-rose-50 text-rose-700 border border-rose-100"
                        : "bg-slate-50 text-slate-600 border border-slate-100"
                    }`}>
                      {camp.status}
                    </span>
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-400 font-medium">
                      {camp.leadsCount || 0} leads (Target: {camp.leadsLimit || 10})
                    </span>

                    {/* Trigger Button */}
                    {camp.status !== "Ready" && camp.status !== "Extracting" ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRunCampaign(camp.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded transition-all cursor-pointer"
                        id={`btn-run-campaign-${camp.id}`}
                      >
                        <Play className="h-3 w-3 fill-blue-700 text-blue-700" />
                        Run AI Extract
                      </button>
                    ) : camp.status === "Extracting" ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-amber-600 font-semibold">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Searching Web...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-semibold">
                        <Check className="h-3.5 w-3.5" /> Ready
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Campaign Leads Display Pane */}
      <div className="lg:col-span-2 space-y-6 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        {selectedCampaign ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-blue-600 tracking-wider block">Active Campaign Inspection</span>
                <h2 className="text-2xl font-bold text-slate-900 mt-1">{selectedCampaign.name}</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Extracted from query: <span className="font-semibold text-slate-600">"{selectedCampaign.businessType} in {selectedCampaign.area}"</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onRefresh && (
                  <button
                    onClick={onRefresh}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 hover:text-slate-900 transition-all shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
                    id={`btn-refresh-campaign-leads-${selectedCampaign.id}`}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-blue-600" : ""}`} />
                    Refresh
                  </button>
                )}

                {onDeleteCampaign && (
                  <button
                    onClick={() => handleDeleteClick(selectedCampaign.id, selectedCampaign.name)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-100 rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-700 transition-all shadow-sm active:scale-95 cursor-pointer"
                    id={`btn-delete-campaign-${selectedCampaign.id}`}
                    title="Delete Campaign"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}

                {selectedCampaign.status !== "Ready" && selectedCampaign.status !== "Extracting" && (
                  <button
                    onClick={() => handleRunCampaign(selectedCampaign.id)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded transition-all shadow-sm active:scale-95 cursor-pointer"
                    id={`btn-inspect-run-${selectedCampaign.id}`}
                  >
                    <Play className="h-4 w-4 fill-white" />
                    Extract with Google Grounding
                  </button>
                )}
              </div>
            </div>

            {/* Campaign state view */}
            {selectedCampaign.status === "Extracting" || loadingCampaigns[selectedCampaign.id] ? (
              <div className="space-y-6">
                <div className="bg-gradient-to-r from-blue-50/50 to-indigo-50/50 border border-blue-100 rounded-2xl p-6 space-y-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-blue-600 rounded-xl text-white shadow-md animate-pulse">
                        <Loader2 className="h-5 w-5 animate-spin" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-950 uppercase tracking-wider">Live AI Lead Extraction</h3>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">
                          {campaignLeads.length === 0 
                            ? "Connecting to Google Search index & local maps..." 
                            : `Saving extracted business records (${campaignLeads.length} of ${selectedCampaign.leadsLimit || 25} found)`}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-blue-700 bg-blue-100/80 px-2.5 py-1 rounded-full border border-blue-200">
                        {campaignLeads.length > 0 
                          ? `${Math.min(100, Math.round((campaignLeads.length / (selectedCampaign.leadsLimit || 25)) * 100))}% Complete`
                          : "Initializing..."}
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200/40">
                    <div 
                      className="bg-blue-600 h-full rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${Math.min(100, Math.round((campaignLeads.length / (selectedCampaign.leadsLimit || 25)) * 100))}%` }}
                    />
                  </div>

                  {/* Dynamic Extraction Log */}
                  <div className="flex items-center gap-2.5 text-[11px] text-slate-500 bg-white p-3 rounded-xl border border-slate-200/50 shadow-2xs">
                    <Sparkles className="h-3.5 w-3.5 text-yellow-500 shrink-0 animate-bounce" />
                    <span className="truncate font-mono">
                      {campaignLeads.length === 0 
                        ? "Waiting for Gemini ground Search connection..." 
                        : `Live: Discovered "${campaignLeads[campaignLeads.length - 1]?.businessName}" (${campaignLeads[campaignLeads.length - 1]?.category})`}
                    </span>
                  </div>
                </div>

                {/* Show leads list so far if available */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Live Extracted Results ({campaignLeads.length} / {selectedCampaign.leadsLimit || 25})
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-100 animate-pulse">
                      <Loader2 className="h-3 w-3 animate-spin" /> Gathering more leads...
                    </span>
                  </div>

                  {campaignLeads.length === 0 ? (
                    <div className="bg-slate-50/50 border border-slate-200 border-dashed rounded-xl p-12 text-center space-y-3">
                      <Loader2 className="h-8 w-8 text-slate-300 animate-spin mx-auto" />
                      <p className="text-xs text-slate-400">Gemini model is scanning real-world local matches. Leads will start appearing here in a few seconds...</p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-1">
                      <AnimatePresence initial={false}>
                        {campaignLeads.map((lead) => (
                          <motion.div 
                            key={lead.id}
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 transition-all shadow-2xs"
                          >
                            <div className="space-y-1.5 max-w-lg">
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-slate-900 text-sm sm:text-base">{lead.businessName}</h4>
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-white text-slate-500 rounded border border-slate-200">{lead.category}</span>
                              </div>
                              {lead.address && <p className="text-xs text-slate-500">{lead.address}</p>}
                              
                              {/* Links/details row */}
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 font-medium">
                                {lead.website && (
                                  <a 
                                    href={lead.website.startsWith("http") ? lead.website : `https://${lead.website}`} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 text-blue-600 hover:underline"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" /> {lead.website}
                                  </a>
                                )}
                                {lead.phone && (
                                  <span className="inline-flex items-center gap-0.5"><Phone className="h-3.5 w-3.5" /> {lead.phone}</span>
                                )}
                                {lead.email && (
                                  <span className="inline-flex items-center gap-0.5"><Mail className="h-3.5 w-3.5" /> {lead.email}</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-center">
                              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 animate-pulse flex items-center gap-1 border border-blue-100">
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-ping" /> Extracting
                              </span>
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              </div>
            ) : selectedCampaign.status === "Failed" ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-12 text-center space-y-4">
                <div className="inline-flex p-4 rounded-xl bg-rose-50 text-rose-500 border border-rose-100">
                  <AlertCircle className="h-10 w-10" />
                </div>
                <div className="max-w-md mx-auto space-y-2">
                  <h3 className="text-lg font-bold text-slate-900">Grounding Extraction Failed</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    The search request failed or the model returned unstructured content. Please verify your internet connectivity or ensure your Gemini API key is valid.
                  </p>
                </div>
                <button
                  onClick={() => handleRunCampaign(selectedCampaign.id)}
                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded hover:bg-slate-50 transition-colors"
                >
                  Retry Extraction
                </button>
              </div>
            ) : campaignLeads.length === 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-12 text-center space-y-4">
                <Search className="h-12 w-12 text-slate-300 mx-auto" />
                <div className="max-w-md mx-auto space-y-1">
                  <h3 className="text-md font-bold text-slate-800">No leads extracted yet</h3>
                  <p className="text-xs text-slate-400">
                    This campaign is ready. Press the button above to extract active business leads using live search data.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Live Extracted Results ({campaignLeads.length})</span>
                  <span className="text-xs text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full font-bold">100% Real-time Grounded</span>
                </div>

                <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                  {campaignLeads.map((lead) => (
                    <div 
                      key={lead.id}
                      className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 transition-all"
                    >
                      <div className="space-y-1.5 max-w-lg">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-slate-900 text-sm sm:text-base">{lead.businessName}</h4>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-white text-slate-500 rounded border border-slate-200">{lead.category}</span>
                        </div>
                        {lead.address && <p className="text-xs text-slate-500">{lead.address}</p>}
                        
                        {/* Links/details row */}
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 font-medium">
                          {lead.website && (
                            <a 
                              href={lead.website.startsWith("http") ? lead.website : `https://${lead.website}`} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-blue-600 hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" /> {lead.website}
                            </a>
                          )}
                          {lead.phone && (
                            <span className="inline-flex items-center gap-0.5"><Phone className="h-3.5 w-3.5" /> {lead.phone}</span>
                          )}
                          {lead.email && (
                            <span className="inline-flex items-center gap-0.5"><Mail className="h-3.5 w-3.5" /> {lead.email}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <span className="text-xs font-bold px-2.5 py-1 rounded bg-blue-50 text-blue-700">
                          {lead.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="h-96 flex flex-col items-center justify-center text-slate-400 text-center p-8">
            <Search className="h-12 w-12 text-slate-300 mb-3" />
            <p className="text-sm font-medium text-slate-600">Select a campaign to inspect leads</p>
            <p className="text-xs text-slate-400 max-w-sm mt-1">
              Choose an active query from the list, or create a brand-new target search parameters to fetch prospects.
            </p>
          </div>
        )}
      </div>

      {/* Add Campaign Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-xl p-6 border border-slate-200 max-w-md w-full shadow-lg space-y-6"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Define Prospect Search</h3>
                  <p className="text-xs text-slate-400">Target a specific area and business category</p>
                </div>
                <button 
                  onClick={() => setShowAddModal(false)}
                  className="text-slate-400 hover:text-slate-600 text-sm cursor-pointer font-bold"
                >
                  ✕
                </button>
              </div>

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-100 text-rose-700 text-xs rounded flex items-center gap-2">
                  <AlertCircle className="h-4 w-4" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleCreateCampaign} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Campaign Friendly Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Austin Dentistry Outreach"
                    className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Business Type</label>
                    <input
                      type="text"
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      placeholder="Dentist, Cafe, Builder"
                      className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                      required
                    />
                  </div>
                  <div className="space-y-1 relative" ref={autocompleteRef}>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Area / Location</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={area}
                        onChange={(e) => {
                          isSelectingSuggestionRef.current = false;
                          setArea(e.target.value);
                          setShowSuggestions(true);
                        }}
                        onFocus={() => {
                          if (area.length >= 3) {
                            setShowSuggestions(true);
                          }
                        }}
                        placeholder="Darbhanga, India"
                        className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500 pr-8"
                        required
                        autoComplete="off"
                      />
                      {loadingSuggestions && (
                        <div className="absolute right-2 top-2">
                          <Loader2 className="h-3.5 w-3.5 text-blue-500 animate-spin" />
                        </div>
                      )}
                    </div>

                    {showSuggestions && areaSuggestions.length > 0 && (
                      <div className="absolute z-50 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100">
                        {areaSuggestions.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSelectSuggestion(item.display_name)}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 text-xs text-slate-700 transition-colors flex items-start gap-1.5 cursor-pointer"
                          >
                            <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                            <span>{item.display_name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Leads Quantity to Extract</label>
                    <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{leadsLimit} Leads</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Choose the target business count. Higher counts might take slightly longer to fetch.
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[25, 50, 100, 150, 200].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setLeadsLimit(num)}
                        className={`py-2 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                          leadsLimit === num
                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                            : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                        id={`btn-limit-select-${num}`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quality Filters */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Lead Quality Filters</label>
                  <p className="text-[11px] text-slate-400">
                    Strictly filter and only retrieve leads containing specific contact channels:
                  </p>
                  <div className="flex flex-col gap-2.5 bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={requiresEmail}
                        onChange={(e) => setRequiresEmail(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        id="chk-requires-email"
                      />
                      <span>Email address available</span>
                    </label>

                    <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={requiresWebsite}
                        onChange={(e) => setRequiresWebsite(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        id="chk-requires-website"
                      />
                      <span>Website URL available</span>
                    </label>

                    <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={requiresWhatsapp}
                        onChange={(e) => setRequiresWhatsapp(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        id="chk-requires-whatsapp"
                      />
                      <span>WhatsApp / Phone number available</span>
                    </label>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700 rounded"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={adding}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                    id="btn-submit-campaign"
                  >
                    {adding ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        Create Campaign
                        <ArrowRight className="h-3 w-3" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Custom Campaign Delete Confirmation Modal */}
      <AnimatePresence>
        {campToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCampToDelete(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs"
            />
            
            {/* Modal Box */}
            <motion.div
              initial={{ scale: 0.95, y: 15, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 15, opacity: 0 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="relative bg-white border border-slate-200 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 text-left"
            >
              <div className="flex items-center gap-3 text-rose-600">
                <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center border border-rose-100 shrink-0">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Campaign?</h3>
                  <p className="text-xs text-slate-400">This action cannot be undone.</p>
                </div>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3 space-y-2">
                <p>Are you sure you want to delete the prospecting campaign <span className="font-bold text-slate-800">"{campToDelete.name}"</span>?</p>
                <p className="text-[10px] text-slate-400 font-medium">Note: This will keep any extracted prospects inside your main CRM database, but will remove this campaign folder list.</p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setCampToDelete(null)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDeleteCampaign}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                  id="btn-confirm-delete-campaign"
                >
                  Delete Campaign
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
