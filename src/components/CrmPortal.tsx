import { useState } from "react";
import { Lead, MessageTemplate, Campaign } from "../types";
import { 
  Search, Filter, Mail, MessageSquare, Link as LinkIcon, 
  ChevronDown, ChevronUp, Save, Clock, HelpCircle, AlertCircle,
  ExternalLink, Check, Play, RefreshCw, Send, CheckCircle2, XCircle,
  Plus, Trash2, FileSpreadsheet, Phone, MessageCircle, Sparkles, Cpu, TrendingUp, Copy
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface CrmPortalProps {
  leads: Lead[];
  templates: MessageTemplate[];
  campaigns: Campaign[];
  onUpdateLeadStatus: (id: string, status: Lead['status'], notes?: string) => Promise<void>;
  onTriggerOutreach: (leadId: string, templateId: string, status: any) => Promise<{ directLink: string; messageContent: string; subject?: string } | null>;
  refreshStats: () => void;
  onAddManualLead?: () => void;
  onDeleteLead?: (id: string) => Promise<boolean>;
  onDeleteLeadsBulk?: (ids: string[]) => Promise<boolean>;
  refreshing?: boolean;
}

export default function CrmPortal({ 
  leads, 
  templates, 
  campaigns,
  onUpdateLeadStatus, 
  onTriggerOutreach,
  refreshStats,
  onAddManualLead,
  onDeleteLead,
  onDeleteLeadsBulk,
  refreshing = false
}: CrmPortalProps) {
  // Search and filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<Lead['status'] | 'All'>('All');
  const [campaignFilter, setCampaignFilter] = useState<string>('All');
  
  // Lead expansion states
  const [expandedLeadId, setExpandedLeadId] = useState<string | null>(null);
  
  // Notes drafting state
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  
  // Outreach selection states
  const [selectedTemplateId, setSelectedTemplateId] = useState<Record<string, string>>({});
  const [sendingOutreach, setSendingOutreach] = useState<Record<string, boolean>>({});
  const [outreachResult, setOutreachResult] = useState<Record<string, { 
    directLink: string; 
    messageContent: string; 
    subject?: string;
    channel: string;
  } | null>>({});
  
  // Custom delete confirmation state
  const [leadToDelete, setLeadToDelete] = useState<{ id: string; name: string } | null>(null);

  // Bulk delete confirmation states
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [bulkDeleteType, setBulkDeleteType] = useState<'filtered' | 'all'>('filtered');
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // AI generation states
  const [generatingAi, setGeneratingAi] = useState<Record<string, boolean>>({});
  const [aiError, setAiError] = useState<Record<string, string>>({});
  const [copiedStates, setCopiedStates] = useState<Record<string, boolean>>({});

  const handleGenerateAiInsight = async (leadId: string) => {
    setGeneratingAi(prev => ({ ...prev, [leadId]: true }));
    setAiError(prev => ({ ...prev, [leadId]: "" }));
    try {
      const response = await fetch(`/api/leads/${leadId}/ai-insight`, {
        method: "POST"
      });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Failed to generate insights.");
      }
      // Refresh stats so parent pulls updated lead with aiInsight
      refreshStats();
    } catch (err: any) {
      setAiError(prev => ({ ...prev, [leadId]: err.message || "Something went wrong." }));
    } finally {
      setGeneratingAi(prev => ({ ...prev, [leadId]: false }));
    }
  };

  const handleCopyToClipboard = (leadId: string, text: string, type: string) => {
    navigator.clipboard.writeText(text);
    const key = `${leadId}-${type}`;
    setCopiedStates(prev => ({ ...prev, [key]: true }));
    setTimeout(() => {
      setCopiedStates(prev => ({ ...prev, [key]: false }));
    }, 2000);
  };

  // Apply search/filters
  const filteredLeads = leads.filter((lead) => {
    const matchesSearch = 
      lead.businessName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (lead.category && lead.category.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (lead.area && lead.area.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'All' || lead.status === statusFilter;
    
    let matchesCampaign = true;
    if (campaignFilter !== 'All') {
      const selectedCamp = campaigns.find(c => c.id === campaignFilter);
      matchesCampaign = selectedCamp ? !!(selectedCamp.leads && selectedCamp.leads.includes(lead.id)) : false;
    }

    return matchesSearch && matchesStatus && matchesCampaign;
  });

  const handleUpdateStatus = async (leadId: string, status: Lead['status']) => {
    await onUpdateLeadStatus(leadId, status);
    refreshStats();
  };

  const handleSaveNotes = async (leadId: string) => {
    const notes = draftNotes[leadId];
    if (notes === undefined) return;
    await onUpdateLeadStatus(leadId, leads.find(l => l.id === leadId)!.status, notes);
    // Alert user notes saved successfully
    setDraftNotes(prev => {
      const next = { ...prev };
      delete next[leadId];
      return next;
    });
  };

  const handleSendOutreach = async (leadId: string) => {
    const templateId = selectedTemplateId[leadId];
    if (!templateId) return;

    setSendingOutreach(prev => ({ ...prev, [leadId]: true }));
    try {
      // Simulate/register the outreach
      const result = await onTriggerOutreach(leadId, templateId, "Sent");
      const activeTemplate = templates.find(t => t.id === templateId);
      
      if (result && activeTemplate) {
        setOutreachResult(prev => ({
          ...prev,
          [leadId]: {
            directLink: result.directLink,
            messageContent: result.messageContent,
            subject: result.subject,
            channel: activeTemplate.channel
          }
        }));
        
        // Advance lead status to Contacted if it was New
        const currentLead = leads.find(l => l.id === leadId);
        if (currentLead && currentLead.status === "New") {
          await onUpdateLeadStatus(leadId, "Contacted");
        }
        refreshStats();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSendingOutreach(prev => ({ ...prev, [leadId]: false }));
    }
  };

  const handleExportToCSV = () => {
    if (filteredLeads.length === 0) return;
    
    // Define headers
    const headers = ["Business Name", "Category", "Area", "Address", "Website", "Phone", "Email", "Status", "Notes"];
    
    // Define rows
    const rows = filteredLeads.map(lead => [
      lead.businessName,
      lead.category || "",
      lead.area || "",
      lead.address || "",
      lead.website || "",
      lead.phone || "",
      lead.email || "",
      lead.status || "",
      lead.notes || ""
    ]);
    
    // Construct CSV content
    const csvContent = [
      headers.join(","),
      ...rows.map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))
    ].join("\n");
    
    // Download trigger
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `outbound_ai_leads_${new Date().toISOString().slice(0,10)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteLeadClick = (e: React.MouseEvent, leadId: string, leadName: string) => {
    e.stopPropagation();
    setLeadToDelete({ id: leadId, name: leadName });
  };

  const handleConfirmDeleteLead = async () => {
    if (leadToDelete && onDeleteLead) {
      await onDeleteLead(leadToDelete.id);
      if (expandedLeadId === leadToDelete.id) {
        setExpandedLeadId(null);
      }
    }
    setLeadToDelete(null);
  };

  const handleConfirmBulkDelete = async () => {
    if (!onDeleteLeadsBulk) return;
    setBulkDeleting(true);
    const idsToDelete = bulkDeleteType === 'filtered' 
      ? filteredLeads.map(l => l.id) 
      : leads.map(l => l.id);
    
    await onDeleteLeadsBulk(idsToDelete);
    setBulkDeleting(false);
    setShowBulkDeleteModal(false);
    refreshStats();
  };

  // Helper for Status color classes
  const getStatusBadgeClass = (status: Lead['status']) => {
    switch (status) {
      case "New": return "bg-blue-50 text-blue-700 border border-blue-100";
      case "Contacted": return "bg-purple-50 text-purple-700 border border-purple-100";
      case "Interested": return "bg-amber-50 text-amber-700 border border-amber-100";
      case "Not Interested": return "bg-slate-100 text-slate-600 border border-slate-200";
      case "Converted": return "bg-emerald-50 text-emerald-700 border border-emerald-100";
      default: return "bg-slate-50 text-slate-600";
    }
  };

  // Channel icons
  const getChannelIcon = (channel: string) => {
    switch (channel) {
      case "Email": return <Mail className="h-4 w-4 text-indigo-500" />;
      case "WhatsApp": return <MessageSquare className="h-4 w-4 text-emerald-500" />;
      case "LinkedIn": return <LinkIcon className="h-4 w-4 text-sky-500" />;
      default: return <Send className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-6" id="crm-tab">
      
      {/* Filters & Control Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Lead CRM Portal</h2>
            <p className="text-xs text-slate-400">Track and nurture relationships with personalized multi-channel outreach</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onAddManualLead && (
              <button
                onClick={onAddManualLead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition-all cursor-pointer shadow-sm active:scale-95"
                id="btn-crm-add-manual"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Manual Lead
              </button>
            )}
            <button
              onClick={handleExportToCSV}
              disabled={filteredLeads.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-lg transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              id="btn-crm-export-csv"
              title="Export currently filtered leads to CSV"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Export CSV
            </button>
            <button
              onClick={refreshStats}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-lg transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
              id="btn-crm-refresh"
              title="Refresh CRM and Campaign stats"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-blue-600 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {onDeleteLeadsBulk && leads.length > 0 && (
              <button
                onClick={() => {
                  setBulkDeleteType('filtered');
                  setShowBulkDeleteModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs rounded-lg transition-all cursor-pointer shadow-xs active:scale-95"
                id="btn-crm-delete-all"
                title="Bulk delete option for leads"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                Delete All
              </button>
            )}
            <div className="flex items-center gap-2 text-[10px] uppercase font-bold bg-blue-50 text-blue-700 px-3 py-1.5 rounded-lg border border-blue-100">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Links Active</span>
            </div>
          </div>
        </div>

        {/* Interactive Pipeline Widget */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-1 border-t border-slate-100">
          {[
            { status: 'New', label: 'New Prospects', color: 'border-blue-100 bg-blue-50/20 text-blue-700', activeColor: 'bg-blue-600 text-white border-blue-600', icon: Clock, count: leads.filter(l => l.status === 'New').length },
            { status: 'Contacted', label: 'Contacted', color: 'border-purple-100 bg-purple-50/20 text-purple-700', activeColor: 'bg-purple-600 text-white border-purple-600', icon: Mail, count: leads.filter(l => l.status === 'Contacted').length },
            { status: 'Interested', label: 'Interested', color: 'border-amber-100 bg-amber-50/20 text-amber-700', activeColor: 'bg-amber-500 text-white border-amber-500', icon: Check, count: leads.filter(l => l.status === 'Interested').length },
            { status: 'Converted', label: 'Converted', color: 'border-emerald-100 bg-emerald-50/20 text-emerald-700', activeColor: 'bg-emerald-600 text-white border-emerald-600', icon: CheckCircle2, count: leads.filter(l => l.status === 'Converted').length },
            { status: 'Not Interested', label: 'Unresponsive', color: 'border-slate-100 bg-slate-50/20 text-slate-600', activeColor: 'bg-slate-700 text-white border-slate-700', icon: XCircle, count: leads.filter(l => l.status === 'Not Interested').length },
          ].map((stage) => {
            const isSelected = statusFilter === stage.status;
            const Icon = stage.icon;
            return (
              <button
                key={stage.status}
                onClick={() => setStatusFilter(isSelected ? 'All' : stage.status as any)}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all duration-200 cursor-pointer shadow-2xs hover:shadow-xs active:scale-95 ${
                  isSelected 
                    ? stage.activeColor + " scale-[1.02] ring-2 ring-blue-500/10" 
                    : stage.color + " hover:bg-slate-50/50 hover:border-slate-300"
                }`}
                id={`crm-pipeline-card-${stage.status}`}
              >
                <div className="flex items-center justify-between w-full">
                  <Icon className={`h-4 w-4 ${isSelected ? 'text-white' : ''}`} />
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-white text-slate-800 border border-slate-100'
                  }`}>
                    {stage.count}
                  </span>
                </div>
                <div className="mt-2">
                  <span className="text-[9px] font-bold uppercase tracking-wider block opacity-75">
                    {stage.label}
                  </span>
                  <span className="text-xs font-semibold leading-tight block mt-0.5">
                    {stage.count === 1 ? '1 prospect' : `${stage.count} prospects`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          
          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name or area..."
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              id="crm-search-input"
            />
          </div>

          {/* Campaign selection dropdown */}
          <div className="relative">
            <select
              value={campaignFilter}
              onChange={(e) => setCampaignFilter(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer appearance-none"
              id="crm-campaign-filter"
            >
              <option value="All">All Campaigns</option>
              {campaigns.map((camp) => (
                <option key={camp.id} value={camp.id}>{camp.name}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
          </div>

          {/* Status filter */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer appearance-none"
              id="crm-status-filter"
            >
              <option value="All">All Pipeline Statuses</option>
              <option value="New">New</option>
              <option value="Contacted">Contacted</option>
              <option value="Interested">Interested</option>
              <option value="Not Interested">Not Interested</option>
              <option value="Converted">Converted</option>
            </select>
            <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
          </div>

          {/* Active stats badge */}
          <div className="flex items-center justify-center p-2 bg-slate-50 border border-slate-200 rounded text-xs font-semibold text-slate-600">
            Showing {filteredLeads.length} of {leads.length} total leads
          </div>
        </div>
      </div>

      {/* CRM Main Lists */}
      {filteredLeads.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-16 text-center text-slate-400">
          <Filter className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700">No matching leads found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1 mb-4">
            Try adjusting your search query, selecting another campaign filter, or run a lead extraction campaign to fetch prospects.
          </p>
          {onAddManualLead && (
            <button
              onClick={onAddManualLead}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition-all cursor-pointer shadow-sm active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Add Manual Lead
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredLeads.map((lead) => {
            const isExpanded = expandedLeadId === lead.id;
            const curTemplateId = selectedTemplateId[lead.id] || "";
            const isSending = sendingOutreach[lead.id] || false;
            const hasResult = outreachResult[lead.id];
            
            // Available templates filtered by what details lead has
            const applicableTemplates = templates.filter((tpl) => {
              if (tpl.channel === "Email" && !lead.email) return false;
              if (tpl.channel === "WhatsApp" && !lead.whatsapp) return false;
              return true;
            });

            return (
              <motion.div
                key={lead.id}
                layout="position"
                className={`bg-white border rounded-xl shadow-sm overflow-hidden transition-all duration-200 ${
                  isExpanded ? "border-blue-200 ring-2 ring-blue-500/5" : "border-slate-200 hover:border-slate-300"
                }`}
                id={`crm-lead-row-${lead.id}`}
              >
                {/* Main Header Row */}
                <div 
                  onClick={() => setExpandedLeadId(isExpanded ? null : lead.id)}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/50"
                >
                  <div className="space-y-1 max-w-lg">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900 text-base sm:text-lg">{lead.businessName}</h3>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-slate-50 text-slate-500 rounded border border-slate-200">
                        {lead.category || "Local Business"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>📍 {lead.area}</span>
                      {lead.website && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="text-blue-600 hover:underline">{lead.website}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center" onClick={(e) => e.stopPropagation()}>
                    {/* Direct Contact Options */}
                    <div className="flex items-center gap-1.5 mr-1">
                      {lead.email && (
                        <a
                          href={`mailto:${lead.email}`}
                          className="p-2 text-blue-600 hover:text-blue-700 bg-blue-50/50 hover:bg-blue-100 rounded-lg transition-all border border-blue-100/50 flex items-center justify-center shrink-0 active:scale-90"
                          title={`Send Email to ${lead.email}`}
                          id={`btn-direct-email-${lead.id}`}
                        >
                          <Mail className="h-4 w-4" />
                        </a>
                      )}
                      {(lead.whatsapp || lead.phone) && (
                        <a
                          href={`https://wa.me/${(lead.whatsapp || lead.phone || "").replace(/\D/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-emerald-600 hover:text-emerald-700 bg-emerald-50/50 hover:bg-emerald-100 rounded-lg transition-all border border-emerald-100/50 flex items-center justify-center shrink-0 active:scale-90"
                          title={`Chat on WhatsApp (${lead.whatsapp || lead.phone})`}
                          id={`btn-direct-wa-${lead.id}`}
                        >
                          <MessageCircle className="h-4 w-4" />
                        </a>
                      )}
                    </div>

                    {/* Interactive Dropdown pipeline status */}
                    <div className="relative">
                      <select
                        value={lead.status}
                        onChange={(e) => handleUpdateStatus(lead.id, e.target.value as any)}
                        className={`text-xs font-bold px-3 py-1.5 rounded border appearance-none cursor-pointer pr-8 focus:outline-hidden ${getStatusBadgeClass(lead.status)}`}
                        id={`status-dropdown-${lead.id}`}
                      >
                        <option value="New">New</option>
                        <option value="Contacted">Contacted</option>
                        <option value="Interested">Interested</option>
                        <option value="Not Interested">Not Interested</option>
                        <option value="Converted">Converted</option>
                      </select>
                      <ChevronDown className="absolute right-2.5 top-2.5 h-3.5 w-3.5 pointer-events-none opacity-60" />
                    </div>

                    <button
                      onClick={() => setExpandedLeadId(isExpanded ? null : lead.id)}
                      className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded"
                      id={`btn-expand-lead-${lead.id}`}
                    >
                      {isExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                    </button>

                    {onDeleteLead && (
                      <button
                        onClick={(e) => handleDeleteLeadClick(e, lead.id, lead.businessName)}
                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors active:scale-90"
                        title="Delete Prospect"
                        id={`btn-delete-lead-${lead.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Details Section */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-slate-100 bg-slate-50/20 p-6 space-y-6"
                    >
                      {/* Grid containing Outreach Sender & Relationship Tracking */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        
                        {/* Outreach Launch Box */}
                        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                          <div className="flex items-center gap-2">
                            <Send className="h-4 w-4 text-blue-600" />
                            <h4 className="font-bold text-slate-900 text-sm">Personalized Marketing Outreach</h4>
                          </div>

                          <div className="space-y-3">
                            {templates.length === 0 ? (
                              <p className="text-xs text-slate-400">Create outreach templates in the "Message Templates" tab to get started.</p>
                            ) : (
                              <div className="space-y-4">
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Select Template</label>
                                  <div className="relative">
                                    <select
                                      value={curTemplateId}
                                      onChange={(e) => {
                                        setSelectedTemplateId(prev => ({ ...prev, [lead.id]: e.target.value }));
                                        // Reset previous output preview
                                        setOutreachResult(prev => ({ ...prev, [lead.id]: null }));
                                      }}
                                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 cursor-pointer appearance-none"
                                      id={`crm-template-select-${lead.id}`}
                                    >
                                      <option value="">-- Choose Campaign Message --</option>
                                      {applicableTemplates.map((tpl) => (
                                        <option key={tpl.id} value={tpl.id}>{tpl.name} ({tpl.channel})</option>
                                      ))}
                                    </select>
                                    <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                                  </div>
                                </div>

                                {curTemplateId && (
                                  <div className="space-y-4 pt-1">
                                    <button
                                      onClick={() => handleSendOutreach(lead.id)}
                                      disabled={isSending}
                                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded shadow-sm cursor-pointer active:scale-95 disabled:opacity-50"
                                      id={`btn-outreach-generate-${lead.id}`}
                                    >
                                      {isSending ? (
                                        <>
                                          <RefreshCw className="h-4 w-4 animate-spin" />
                                          Interpolating Pitch...
                                        </>
                                      ) : (
                                        <>
                                          <Play className="h-4 w-4 fill-white" />
                                          Interpolate & Prepare Message
                                        </>
                                      )}
                                    </button>

                                    {/* Action Results / Instant Click Launcher */}
                                    {hasResult && (
                                      <motion.div 
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                                      >
                                        <div className="flex items-center justify-between">
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Generated Copy</span>
                                          <span className="flex items-center gap-1 text-emerald-600 text-[10px] font-bold bg-emerald-50 px-2 py-0.5 rounded-full">
                                            <Check className="h-3 w-3" /> Outreach Logged
                                          </span>
                                        </div>

                                        {hasResult.subject && (
                                          <p className="text-xs font-semibold text-slate-800">
                                            Subject: <span className="font-normal text-slate-600">{hasResult.subject}</span>
                                          </p>
                                        )}
                                        <div className="p-3 bg-white border border-slate-200 rounded text-slate-600 text-xs font-normal whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto">
                                          {hasResult.messageContent}
                                        </div>

                                        {/* Direct Instant Action click links */}
                                        {hasResult.directLink && (
                                          <a
                                            href={hasResult.directLink}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded shadow-sm transition-colors cursor-pointer"
                                            id={`btn-direct-outreach-link-${lead.id}`}
                                          >
                                            {getChannelIcon(hasResult.channel)}
                                            Open Pre-Filled {hasResult.channel} Direct
                                            <ExternalLink className="h-3.5 w-3.5" />
                                          </a>
                                        )}
                                      </motion.div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* CRM Relationship tracker (Notes & Details) */}
                        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 flex flex-col justify-between">
                          <div className="space-y-4">
                            <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                              <HelpCircle className="h-4 w-4 text-slate-400" />
                              <h4 className="font-bold text-slate-900 text-sm">Prospect Relationship Notes</h4>
                            </div>

                            {/* Info Fields */}
                            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                              <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Address</span>
                                <p className="font-medium text-slate-700 truncate">{lead.address || "N/A"}</p>
                              </div>
                              <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Direct Category</span>
                                <p className="font-medium text-slate-700">{lead.category || "N/A"}</p>
                              </div>
                              <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Email Address</span>
                                {lead.email ? (
                                  <a 
                                    href={`mailto:${lead.email}`}
                                    className="font-semibold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 mt-0.5"
                                    title="Click to send email"
                                  >
                                    <Mail className="h-3 w-3 shrink-0" />
                                    <span className="truncate">{lead.email}</span>
                                  </a>
                                ) : (
                                  <p className="font-medium text-slate-400 mt-0.5">N/A</p>
                                )}
                              </div>
                              <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">WhatsApp / Phone</span>
                                {lead.whatsapp || lead.phone ? (
                                  <a 
                                    href={`https://wa.me/${(lead.whatsapp || lead.phone || "").replace(/\D/g, "")}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline flex items-center gap-1 mt-0.5"
                                    title="Click to chat on WhatsApp"
                                  >
                                    <MessageCircle className="h-3 w-3 shrink-0" />
                                    <span>{lead.whatsapp || lead.phone}</span>
                                  </a>
                                ) : (
                                  <p className="font-medium text-slate-400 mt-0.5">N/A</p>
                                )}
                              </div>
                            </div>

                            {/* Notes Textarea */}
                            <div className="space-y-1.5 pt-2">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Internal CRM Notes</label>
                              <textarea
                                value={draftNotes[lead.id] !== undefined ? draftNotes[lead.id] : (lead.notes || "")}
                                onChange={(e) => setDraftNotes(prev => ({ ...prev, [lead.id]: e.target.value }))}
                                placeholder="Add custom notes about this deal, meetings, customer pain points, or project specifications..."
                                className="w-full h-24 p-2 bg-slate-50 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:bg-white"
                                id={`crm-notes-input-${lead.id}`}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-4">
                            {draftNotes[lead.id] !== undefined && (
                              <button
                                onClick={() => handleSaveNotes(lead.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded cursor-pointer"
                                id={`crm-notes-save-${lead.id}`}
                              >
                                <Save className="h-3 w-3" />
                                Save Notes
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* ✨ AI Strategy & Insights section */}
                      <div className="bg-gradient-to-br from-violet-50/50 to-blue-50/20 border border-violet-100 rounded-xl p-6 space-y-4">
                        <div className="flex items-center justify-between border-b border-violet-100 pb-3">
                          <div className="flex items-center gap-2">
                            <div className="p-1.5 bg-violet-600 text-white rounded-lg">
                              <Sparkles className="h-4 w-4" />
                            </div>
                            <div>
                              <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                                AI Strategic Intelligence
                                <span className="text-[10px] bg-violet-100 text-violet-700 font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider">Gemini Powered</span>
                              </h4>
                              <p className="text-[11px] text-slate-500">Industry-specific pain point discovery and tailored marketing pitch recommendation</p>
                            </div>
                          </div>

                          {lead.aiInsight && (
                            <button
                              onClick={() => handleGenerateAiInsight(lead.id)}
                              disabled={generatingAi[lead.id]}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-violet-50 hover:bg-violet-100 text-violet-700 hover:text-violet-800 text-[11px] font-bold rounded-lg border border-violet-200 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                              id={`btn-ai-regenerate-${lead.id}`}
                            >
                              <RefreshCw className={`h-3 w-3 ${generatingAi[lead.id] ? 'animate-spin' : ''}`} />
                              Regenerate Report
                            </button>
                          )}
                        </div>

                        {aiError[lead.id] && (
                          <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-xs flex items-center gap-2 font-medium">
                            <AlertCircle className="h-4 w-4 text-red-500 shrink-0" />
                            <span>{aiError[lead.id]}</span>
                          </div>
                        )}

                        {!lead.aiInsight ? (
                          <div className="flex flex-col items-center justify-center py-6 text-center max-w-lg mx-auto space-y-4">
                            <div className="relative">
                              <div className="absolute inset-0 bg-violet-400 rounded-full blur-xl opacity-25 animate-pulse" />
                              <div className="p-3 bg-violet-100 text-violet-600 rounded-full relative">
                                <Cpu className="h-8 w-8" />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <h5 className="font-bold text-slate-800 text-sm">Generate Custom Conversion Report</h5>
                              <p className="text-xs text-slate-500 leading-relaxed">
                                Let Gemini analyze the category <span className="font-semibold text-slate-700">"{lead.category || "Local Business"}"</span> in <span className="font-semibold text-slate-700">"{lead.area}"</span> to map business pain points, create high-converting hooks, and devise custom pitch campaigns.
                              </p>
                            </div>
                            <button
                              onClick={() => handleGenerateAiInsight(lead.id)}
                              disabled={generatingAi[lead.id]}
                              className="inline-flex items-center gap-2 px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95 disabled:opacity-50"
                              id={`btn-ai-generate-${lead.id}`}
                            >
                              {generatingAi[lead.id] ? (
                                <>
                                  <RefreshCw className="h-4 w-4 animate-spin" />
                                  Analyzing Prospect Category & Area...
                                </>
                              ) : (
                                <>
                                  <Sparkles className="h-4 w-4 fill-white" />
                                  Run AI Synthesis & Generate Pitch
                                </>
                              )}
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {/* Left Box: Business Needs & Strategic Focus */}
                            <div className="bg-white border border-slate-200 rounded-xl p-4.5 space-y-4 shadow-xs">
                              <div>
                                <h5 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 text-violet-700 uppercase tracking-wider">
                                  <TrendingUp className="h-3.5 w-3.5 text-violet-600" />
                                  Discovered Pain Points
                                </h5>
                                <p className="text-[10px] text-slate-400 mt-0.5">Use these key topics to show expert industry-specific intelligence</p>
                              </div>

                              <ul className="space-y-2.5">
                                {lead.aiInsight.painPoints.map((point, index) => (
                                  <li key={index} className="flex items-start gap-2 text-xs">
                                    <span className="h-4.5 w-4.5 shrink-0 bg-violet-50 text-violet-600 font-bold text-[10px] rounded-full flex items-center justify-center border border-violet-100">
                                      {index + 1}
                                    </span>
                                    <span className="text-slate-600 font-medium leading-normal">{point}</span>
                                  </li>
                                ))}
                              </ul>

                              <div className="pt-2.5 border-t border-slate-100">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Tailored Campaign / Promotion Idea</span>
                                <div className="p-3 bg-violet-50/50 border border-violet-100/50 rounded-xl text-xs text-slate-600 italic font-normal leading-normal">
                                  "{lead.aiInsight.outreachIdea}"
                                </div>
                              </div>
                            </div>

                            {/* Right Box: Copyable and Direct Outreach hooks */}
                            <div className="bg-white border border-slate-200 rounded-xl p-4.5 space-y-4 shadow-xs">
                              <div className="space-y-3.5">
                                {/* Starter Hook */}
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600">Conversation Starter Hook</span>
                                    <button
                                      onClick={() => handleCopyToClipboard(lead.id, lead.aiInsight!.suggestedHook, "hook")}
                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-blue-600 transition-colors cursor-pointer"
                                      title="Copy hook to clipboard"
                                    >
                                      {copiedStates[`${lead.id}-hook`] ? (
                                        <span className="text-emerald-600 flex items-center gap-0.5"><Check className="h-3 w-3" /> Copied!</span>
                                      ) : (
                                        <span className="flex items-center gap-0.5"><Copy className="h-3 w-3" /> Copy</span>
                                      )}
                                    </button>
                                  </div>
                                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs text-slate-700 font-medium whitespace-pre-wrap leading-relaxed">
                                    {lead.aiInsight.suggestedHook}
                                  </div>
                                </div>

                                {/* Tailored Pitch Message */}
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600">Tailored Sales Hook (Elevator Pitch)</span>
                                    <button
                                      onClick={() => handleCopyToClipboard(lead.id, lead.aiInsight!.elevatorPitch, "pitch")}
                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-blue-600 transition-colors cursor-pointer"
                                      title="Copy pitch to clipboard"
                                    >
                                      {copiedStates[`${lead.id}-pitch`] ? (
                                        <span className="text-emerald-600 flex items-center gap-0.5"><Check className="h-3 w-3" /> Copied!</span>
                                      ) : (
                                        <span className="flex items-center gap-0.5"><Copy className="h-3 w-3" /> Copy</span>
                                      )}
                                    </button>
                                  </div>
                                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs text-slate-700 font-medium whitespace-pre-wrap leading-relaxed">
                                    {lead.aiInsight.elevatorPitch}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Outreach History log with status indicators */}
                      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                          <Clock className="h-4 w-4 text-slate-400" />
                          <h4 className="font-bold text-slate-900 text-sm">Outreach Timeline & Audit Log</h4>
                        </div>

                        {lead.outreachHistory && lead.outreachHistory.length > 0 ? (
                          <div className="space-y-3">
                            {lead.outreachHistory.map((att, index) => (
                              <div key={index} className="flex items-start justify-between p-3 bg-slate-50/50 rounded-xl text-xs gap-4">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="p-1 rounded-md bg-white border border-slate-200">{getChannelIcon(att.channel)}</span>
                                    <span className="font-bold text-slate-700">{att.templateName || "Custom Message"}</span>
                                  </div>
                                  <p className="text-slate-500 text-[10px] pl-1">Sent: {new Date(att.timestamp).toLocaleString()}</p>
                                </div>

                                {/* Status indicators */}
                                <div className="flex items-center gap-1.5">
                                  {att.status === "Sent" ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 text-teal-700 border border-teal-100 text-[10px] font-bold rounded-full">
                                      <Check className="h-3 w-3" /> Sent
                                    </span>
                                  ) : att.status === "Delivered" ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-100 text-[10px] font-bold rounded-full">
                                      <CheckCircle2 className="h-3 w-3" /> Delivered
                                    </span>
                                  ) : att.status === "Replied" ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-violet-50 text-violet-700 border border-violet-100 text-[10px] font-bold rounded-full">
                                      <Clock className="h-3 w-3" /> Replied
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-100 text-[10px] font-bold rounded-full">
                                      <XCircle className="h-3 w-3" /> Failed
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p-4 border border-dashed border-slate-200 text-center text-slate-400 text-xs rounded">
                            No outreach attempts recorded for this prospect yet.
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Custom Delete Confirmation Modal */}
      <AnimatePresence>
        {leadToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLeadToDelete(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs"
            />
            
            {/* Modal Box */}
            <motion.div
              initial={{ scale: 0.95, y: 15, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 15, opacity: 0 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="relative bg-white border border-slate-200 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-center gap-3 text-rose-600">
                <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center border border-rose-100 shrink-0">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Prospect?</h3>
                  <p className="text-xs text-slate-400">This action cannot be undone.</p>
                </div>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3">
                Are you sure you want to permanently delete prospect <span className="font-bold text-slate-800">"{leadToDelete.name}"</span>?
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setLeadToDelete(null)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDeleteLead}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                  id="btn-confirm-delete-lead"
                >
                  Delete Prospect
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Custom Bulk Delete Confirmation Modal */}
      <AnimatePresence>
        {showBulkDeleteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowBulkDeleteModal(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs"
            />
            
            {/* Modal Box */}
            <motion.div
              initial={{ scale: 0.95, y: 15, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 15, opacity: 0 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="relative bg-white border border-slate-200 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-center gap-3 text-rose-600">
                <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center border border-rose-100 shrink-0">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Bulk Delete Prospects</h3>
                  <p className="text-xs text-slate-400">Remove multiple leads at once. This action cannot be undone.</p>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Choose deletion scope</label>
                
                <div className="space-y-2">
                  <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    bulkDeleteType === 'filtered' ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200 hover:bg-slate-50'
                  }`}>
                    <input 
                      type="radio" 
                      name="bulkDeleteScope" 
                      checked={bulkDeleteType === 'filtered'}
                      onChange={() => setBulkDeleteType('filtered')}
                      className="mt-1 text-rose-600 focus:ring-rose-500 h-4 w-4"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Delete currently filtered leads ({filteredLeads.length})</span>
                      <span className="text-[11px] text-slate-500">Only remove the {filteredLeads.length} leads that match your current search and filters.</span>
                    </div>
                  </label>

                  <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    bulkDeleteType === 'all' ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200 hover:bg-slate-50'
                  }`}>
                    <input 
                      type="radio" 
                      name="bulkDeleteScope" 
                      checked={bulkDeleteType === 'all'}
                      onChange={() => setBulkDeleteType('all')}
                      className="mt-1 text-rose-600 focus:ring-rose-500 h-4 w-4"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Delete all leads in database ({leads.length})</span>
                      <span className="text-[11px] text-slate-500">Completely wipe all {leads.length} leads in the system.</span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3">
                You are about to permanently delete <span className="font-bold text-slate-800">{bulkDeleteType === 'filtered' ? filteredLeads.length : leads.length}</span> prospects. Any associated campaign records will be automatically updated.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowBulkDeleteModal(false)}
                  disabled={bulkDeleting}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmBulkDelete}
                  disabled={bulkDeleting || (bulkDeleteType === 'filtered' ? filteredLeads.length === 0 : leads.length === 0)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  id="btn-confirm-bulk-delete"
                >
                  {bulkDeleting ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    "Delete Selected Prospects"
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
