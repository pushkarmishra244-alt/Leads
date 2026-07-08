import { useState, useEffect } from "react";
import { MessageTemplate, Campaign, Lead } from "../types";
import { 
  Plus, Edit, Trash, FileText, Mail, MessageSquare, Link as LinkIcon,
  Save, Eye, ArrowRight, AlertCircle, Sparkles, Heart, ChevronDown,
  LogOut, CheckCircle2, RefreshCw, Send, Play, Pause, ExternalLink,
  HelpCircle, UserCheck
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { initAuth, googleSignIn, logout } from "../lib/workspaceAuth";
import { User } from "firebase/auth";

interface TemplateManagerProps {
  templates: MessageTemplate[];
  onAddTemplate: (template: Omit<MessageTemplate, 'id'> & { id?: string }) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
  campaigns?: Campaign[];
  leads?: Lead[];
  onTriggerOutreach?: (leadId: string, templateId: string, status: any) => Promise<{ directLink: string; messageContent: string; subject?: string } | null>;
}

export default function TemplateManager({ 
  templates, 
  onAddTemplate, 
  onDeleteTemplate,
  campaigns = [],
  leads = [],
  onTriggerOutreach
}: TemplateManagerProps) {
  // Navigation active sub-tab
  const [activeSubTab, setActiveSubTab] = useState<'builder' | 'automation'>('builder');

  // Core Builder states
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  // Form states
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<MessageTemplate['channel']>("Email");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tplToDelete, setTplToDelete] = useState<{ id: string; name: string } | null>(null);

  // --- Gmail Workspace Automation States ---
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [selectedCampId, setSelectedCampId] = useState<string>("");
  const [selectedTplId, setSelectedTplId] = useState<string>("");
  const [emailStatuses, setEmailStatuses] = useState<Record<string, 'pending' | 'sending' | 'success' | 'failed'>>({});
  const [emailErrors, setEmailErrors] = useState<Record<string, string>>({});
  const [isCampaignRunning, setIsCampaignRunning] = useState(false);
  const [sendProgress, setSendProgress] = useState({ current: 0, total: 0 });
  const [currentSendingIndex, setCurrentSendingIndex] = useState(-1);
  const [activePreviewLeadId, setActivePreviewLeadId] = useState<string | null>(null);

  // Initialize auth state listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, cachedToken) => {
        setUser(currentUser);
        setToken(cachedToken);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      console.error("Login failed:", err);
      alert("Authentication failed: " + (err.message || err));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setEmailStatuses({});
    setEmailErrors({});
  };

  // Placeholder helper
  const placeholders = [
    { code: "{businessName}", label: "Business Name" },
    { code: "{category}", label: "Industry Category" },
    { code: "{area}", label: "City / Area" },
    { code: "{phone}", label: "Phone Number" },
    { code: "{website}", label: "Website URL" },
  ];

  const interpolate = (text: string, lead: Lead) => {
    if (!text) return "";
    return text
      .replace(/{businessName}/g, lead.businessName || "")
      .replace(/{category}/g, lead.category || "")
      .replace(/{area}/g, lead.area || "")
      .replace(/{phone}/g, lead.phone || "")
      .replace(/{website}/g, lead.website || "");
  };

  const handleEdit = (tpl: MessageTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setChannel(tpl.channel);
    setSubject(tpl.subject || "");
    setBody(tpl.body);
    setShowForm(true);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !body) {
      setError("Please provide a template name and message body.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onAddTemplate({
        ...(editingId ? { id: editingId } : {}),
        name,
        channel,
        subject: channel === "Email" ? subject : undefined,
        body
      });
      resetForm();
    } catch (err: any) {
      setError(err.message || "Failed to save template");
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setChannel("Email");
    setSubject("");
    setBody("");
    setShowForm(false);
    setError(null);
  };

  const handleDeleteClick = (id: string, name: string) => {
    setTplToDelete({ id, name });
  };

  const handleConfirmDelete = async () => {
    if (tplToDelete) {
      await onDeleteTemplate(tplToDelete.id);
    }
    setTplToDelete(null);
  };

  const insertPlaceholder = (code: string) => {
    setBody(prev => prev + " " + code);
  };

  const getChannelStyle = (chan: MessageTemplate['channel']) => {
    switch (chan) {
      case "Email": return "bg-blue-50 text-blue-700 border-blue-100";
      case "WhatsApp": return "bg-emerald-50 text-emerald-700 border-emerald-100";
      case "LinkedIn": return "bg-sky-50 text-sky-700 border-sky-100";
      default: return "bg-slate-50 text-slate-700 border-slate-100";
    }
  };

  const getChannelIcon = (chan: MessageTemplate['channel']) => {
    switch (chan) {
      case "Email": return <Mail className="h-4 w-4" />;
      case "WhatsApp": return <MessageSquare className="h-4 w-4" />;
      case "LinkedIn": return <LinkIcon className="h-4 w-4" />;
      default: return <FileText className="h-4 w-4" />;
    }
  };

  // Filter out leads associated with selected campaign
  const selectedCampaign = campaigns.find(c => c.id === selectedCampId);
  const activeTemplate = templates.find(t => t.id === selectedTplId);
  
  const campaignLeads = selectedCampaign && selectedCampaign.leads
    ? leads.filter(l => selectedCampaign.leads.includes(l.id))
    : [];

  // Core Gmail sender action
  const runSingleSend = async (lead: Lead, template: MessageTemplate) => {
    if (!token) throw new Error("Not authenticated with Gmail");
    if (!lead.email) throw new Error("Lead is missing a primary email address");

    const personalizedSubject = interpolate(template.subject || "Outbound AI Partnership Opportunity", lead);
    const personalizedBody = interpolate(template.body, lead);

    // Secure base64url encoding function
    const utf8_to_b64 = (str: string) => {
      return btoa(unescape(encodeURIComponent(str)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    };

    const emailLines = [
      `To: ${lead.email}`,
      `Subject: =?utf-8?B?${utf8_to_b64(personalizedSubject)}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      'Content-Transfer-Encoding: 7bit',
      '',
      personalizedBody.replace(/\n/g, '<br />')
    ];

    const rawMessage = utf8_to_b64(emailLines.join('\r\n'));

    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        raw: rawMessage
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gmail API Error: ${response.status} - ${errorText}`);
    }

    // Trigger CRM backend save to persist outreach effort
    if (onTriggerOutreach) {
      await onTriggerOutreach(lead.id, template.id, "Sent");
    }
  };

  const handleIndividualSend = async (lead: Lead, template: MessageTemplate) => {
    const confirmed = window.confirm(`Send personalized email to "${lead.businessName}" (${lead.email}) from your Gmail?`);
    if (!confirmed) return;

    setEmailStatuses(prev => ({ ...prev, [lead.id]: 'sending' }));
    setEmailErrors(prev => ({ ...prev, [lead.id]: '' }));

    try {
      await runSingleSend(lead, template);
      setEmailStatuses(prev => ({ ...prev, [lead.id]: 'success' }));
    } catch (err: any) {
      console.error(err);
      setEmailStatuses(prev => ({ ...prev, [lead.id]: 'failed' }));
      setEmailErrors(prev => ({ ...prev, [lead.id]: err.message || "Failed to send email" }));
    }
  };

  const startBulkCampaign = async () => {
    if (!activeTemplate) return;
    const leadsWithEmail = campaignLeads.filter(l => l.email && emailStatuses[l.id] !== 'success');
    if (leadsWithEmail.length === 0) {
      alert("No pending leads with valid email addresses found in this campaign.");
      return;
    }

    const confirmed = window.confirm(`Start outbound sequential automation to ${leadsWithEmail.length} leads in campaign? This sends real emails from your Gmail account.`);
    if (!confirmed) return;

    setIsCampaignRunning(true);
    setSendProgress({ current: 0, total: leadsWithEmail.length });

    for (let i = 0; i < leadsWithEmail.length; i++) {
      const lead = leadsWithEmail[i];
      setSendProgress({ current: i + 1, total: leadsWithEmail.length });
      setCurrentSendingIndex(i);

      setEmailStatuses(prev => ({ ...prev, [lead.id]: 'sending' }));
      setEmailErrors(prev => ({ ...prev, [lead.id]: '' }));

      try {
        await runSingleSend(lead, activeTemplate);
        setEmailStatuses(prev => ({ ...prev, [lead.id]: 'success' }));
      } catch (err: any) {
        console.error("Bulk Send Error for lead " + lead.businessName, err);
        setEmailStatuses(prev => ({ ...prev, [lead.id]: 'failed' }));
        setEmailErrors(prev => ({ ...prev, [lead.id]: err.message || "Sending failed" }));
      }

      // 1.5s rate-limit cooling delay
      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    setIsCampaignRunning(false);
    setCurrentSendingIndex(-1);
    alert("Campaign automation finished successfully!");
  };

  return (
    <div className="space-y-6" id="template-manager-container">
      {/* Top Selector Toggle Bar */}
      <div className="flex border-b border-slate-200 bg-white p-1 rounded-xl shadow-xs">
        <button
          onClick={() => setActiveSubTab('builder')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer ${
            activeSubTab === 'builder'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-500 hover:text-slate-900'
          }`}
          id="btn-subtab-builder"
        >
          <FileText className="h-4 w-4" />
          Template Builder
        </button>
        <button
          onClick={() => setActiveSubTab('automation')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-xs sm:text-sm uppercase tracking-wider transition-all cursor-pointer ${
            activeSubTab === 'automation'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-500 hover:text-slate-900'
          }`}
          id="btn-subtab-automation"
        >
          <Sparkles className="h-4 w-4 text-amber-400 fill-amber-400 animate-pulse" />
          Gmail Campaign Automation
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeSubTab === 'builder' ? (
          <motion.div 
            key="builder"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8"
          >
            {/* Templates List Pane */}
            <div className="lg:col-span-1 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Outreach Templates</h2>
                  <p className="text-xs text-slate-400">Manage customizable message templates</p>
                </div>
                <button
                  onClick={() => { resetForm(); setShowForm(true); }}
                  className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm cursor-pointer"
                  title="Create New Template"
                  id="btn-add-template"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
                {templates.map((tpl) => (
                  <div 
                    key={tpl.id}
                    className={`p-5 bg-white border border-slate-200 rounded-xl shadow-sm space-y-3 hover:border-slate-300 transition-all ${
                      editingId === tpl.id ? "ring-2 ring-blue-500 border-blue-200" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm sm:text-base">{tpl.name}</h3>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 mt-2 rounded border text-[10px] font-bold uppercase tracking-wider ${getChannelStyle(tpl.channel)}`}>
                          {getChannelIcon(tpl.channel)}
                          {tpl.channel}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleEdit(tpl)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                          title="Edit Template"
                          id={`btn-edit-tpl-${tpl.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteClick(tpl.id, tpl.name)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                          title="Delete Template"
                          id={`btn-delete-tpl-${tpl.id}`}
                        >
                          <Trash className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {tpl.subject && (
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Subject: <span className="text-slate-600 font-medium capitalize font-sans">{tpl.subject}</span>
                      </p>
                    )}

                    <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed whitespace-pre-wrap">{tpl.body}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Editor / Creator Pane */}
            <div className="lg:col-span-2">
              <AnimatePresence mode="wait">
                {showForm ? (
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 15 }}
                    className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6"
                    id="template-editor"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">
                          {editingId ? "Modify Template" : "Create Message Template"}
                        </h3>
                        <p className="text-xs text-slate-400">Customize templates with inline placeholders</p>
                      </div>
                      <button
                        onClick={resetForm}
                        className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-700 text-xs font-semibold rounded cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    {error && (
                      <div className="p-3 bg-rose-50 border border-rose-100 text-rose-700 text-xs rounded flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        <span>{error}</span>
                      </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Template Name */}
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Template Identifier Name</label>
                          <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g., Quick WhatsApp Welcome"
                            className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                            required
                          />
                        </div>

                        {/* Channel Selection */}
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Outreach Channel Type</label>
                          <div className="relative">
                            <select
                              value={channel}
                              onChange={(e) => setChannel(e.target.value as any)}
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer appearance-none"
                            >
                              <option value="Email">Email</option>
                              <option value="WhatsApp">WhatsApp</option>
                              <option value="LinkedIn">LinkedIn</option>
                            </select>
                            <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                          </div>
                        </div>
                      </div>

                      {/* Subject Line (Email Only) */}
                      {channel === "Email" && (
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Email Subject Line</label>
                          <input
                            type="text"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="e.g., Optimizing conversion for {businessName}"
                            className="w-full px-3 py-2 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>
                      )}

                      {/* Helper buttons for placeholders */}
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Click to Insert Dynamic Placeholders:</span>
                        <div className="flex flex-wrap gap-2">
                          {placeholders.map((ph) => (
                            <button
                              key={ph.code}
                              type="button"
                              onClick={() => insertPlaceholder(ph.code)}
                              className="px-2.5 py-1.5 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 text-slate-600 text-[10px] font-bold border border-slate-200 rounded transition-all cursor-pointer"
                              title={`Insert placeholder: ${ph.label}`}
                            >
                              {ph.code}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Body Content */}
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Message Body Template</label>
                        <textarea
                          value={body}
                          onChange={(e) => setBody(e.target.value)}
                          placeholder="Type your message here... Use placeholders like {businessName} to personalize the content for each prospect."
                          className="w-full h-48 p-3 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500 font-sans"
                          required
                        />
                      </div>

                      {/* Bottom Trigger Submit */}
                      <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                          id="btn-submit-template"
                        >
                          <Save className="h-4 w-4" />
                          {saving ? "Saving..." : "Save Template"}
                        </button>
                      </div>
                    </form>
                  </motion.div>
                ) : (
                  <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-16 text-center text-slate-400 flex flex-col items-center justify-center h-full min-h-[400px]">
                    <Eye className="h-12 w-12 text-slate-300 mb-3" />
                    <h3 className="text-base font-bold text-slate-700">Editor Workspace</h3>
                    <p className="text-xs text-slate-400 max-w-sm mt-1">
                      Select an existing template from the sidebar to edit, or click the plus button to create a custom outreach template.
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="automation"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            {needsAuth ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center max-w-xl mx-auto shadow-sm space-y-6">
                <div className="h-16 w-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto border border-blue-100">
                  <Mail className="h-8 w-8 text-blue-600" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-slate-900">Connect Google Workspace</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                    Connect your Gmail account to enable OutboundAI Bulk Campaign Sending. Securely dispatch customized outreach pitches directly from your own Gmail address with one click.
                  </p>
                </div>
                
                <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl text-left max-w-md mx-auto">
                  <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                    <UserCheck className="h-4 w-4 text-emerald-600" />
                    Secure Sandbox Workspace Scopes:
                  </h4>
                  <ul className="text-[11px] text-slate-500 space-y-1 pl-1 list-disc list-inside">
                    <li>Send campaign emails securely on your behalf</li>
                    <li>Update prospecting campaign logs in real-time</li>
                    <li>Credentials are kept locally in-memory</li>
                  </ul>
                </div>

                <div className="pt-2">
                  <button
                    onClick={handleLogin}
                    disabled={isLoggingIn}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer hover:shadow-lg active:scale-95"
                    id="btn-gmail-login"
                  >
                    {isLoggingIn ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Authenticating...
                      </>
                    ) : (
                      <>
                        <Mail className="h-4.5 w-4.5" />
                        Connect Gmail Account
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Automation Configuration Panel */}
                <div className="lg:col-span-1 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-6 h-fit">
                  {/* Google Profile Status */}
                  <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200/60 rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white font-bold text-sm shadow-xs">
                        {user?.displayName ? user.displayName.slice(0, 1) : "G"}
                      </div>
                      <div className="text-xs">
                        <p className="font-bold text-slate-800 leading-tight">{user?.displayName || "Gmail Account"}</p>
                        <p className="text-[10px] text-slate-400 font-medium truncate max-w-[150px]">{user?.email}</p>
                      </div>
                    </div>
                    <button 
                      onClick={handleLogout}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                      title="Disconnect Account"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Automation Inputs */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-2">Outreach Setup</h3>
                    
                    {/* Select Campaign */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">1. Select Target Campaign</label>
                      <div className="relative">
                        <select
                          value={selectedCampId}
                          onChange={(e) => {
                            setSelectedCampId(e.target.value);
                            setEmailStatuses({});
                            setEmailErrors({});
                          }}
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer appearance-none"
                        >
                          <option value="">-- Choose a Campaign --</option>
                          {campaigns.map(camp => (
                            <option key={camp.id} value={camp.id}>
                              {camp.name} ({camp.leads?.length || 0} leads)
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                      </div>
                    </div>

                    {/* Select Template */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">2. Select Email Template</label>
                      <div className="relative">
                        <select
                          value={selectedTplId}
                          onChange={(e) => setSelectedTplId(e.target.value)}
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:outline-hidden focus:ring-1 focus:ring-blue-500 focus:border-blue-500 cursor-pointer appearance-none"
                        >
                          <option value="">-- Choose an Email Template --</option>
                          {templates.filter(t => t.channel === "Email").map(tpl => (
                            <option key={tpl.id} value={tpl.id}>
                              {tpl.name} {tpl.subject ? `[Subject: ${tpl.subject}]` : ""}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                      </div>
                    </div>
                  </div>

                  {/* Execution Metrics */}
                  {selectedCampaign && activeTemplate && (
                    <div className="p-4 bg-blue-50 border border-blue-100/70 rounded-xl space-y-3 text-xs">
                      <h4 className="font-bold text-blue-900 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4.5 w-4.5 text-blue-600 shrink-0" />
                        Campaign Metrics
                      </h4>
                      <div className="grid grid-cols-2 gap-2 text-[11px] text-blue-800">
                        <div className="bg-white/60 p-2 rounded border border-blue-100">
                          <span className="block text-slate-400 uppercase font-bold text-[9px]">Leads Total</span>
                          <span className="font-bold text-slate-800 text-sm">{campaignLeads.length}</span>
                        </div>
                        <div className="bg-white/60 p-2 rounded border border-blue-100">
                          <span className="block text-slate-400 uppercase font-bold text-[9px]">With Email</span>
                          <span className="font-bold text-slate-800 text-sm">{campaignLeads.filter(l => !!l.email).length}</span>
                        </div>
                        <div className="bg-white/60 p-2 rounded border border-blue-100 col-span-2">
                          <span className="block text-slate-400 uppercase font-bold text-[9px]">Sent in this Session</span>
                          <span className="font-bold text-emerald-600 text-sm">
                            {campaignLeads.filter(l => emailStatuses[l.id] === 'success').length} / {campaignLeads.filter(l => !!l.email).length}
                          </span>
                        </div>
                      </div>

                      {isCampaignRunning ? (
                        <div className="space-y-2 pt-2">
                          <div className="flex justify-between text-[10px] font-bold text-blue-800">
                            <span>SENDING AUTOMATION...</span>
                            <span>{sendProgress.current} / {sendProgress.total}</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div 
                              className="bg-emerald-500 h-full transition-all duration-300"
                              style={{ width: `${(sendProgress.current / sendProgress.total) * 100}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={startBulkCampaign}
                          disabled={campaignLeads.filter(l => l.email && emailStatuses[l.id] !== 'success').length === 0}
                          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors cursor-pointer shadow-xs text-center block"
                        >
                          Launch Bulk Campaign
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Bulk Leads List & Dynamic Personalization Preview */}
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-6">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Automation Queue & Personalization</h3>
                    <p className="text-xs text-slate-400">Review, preview and trigger emails personalized automatically for each target</p>
                  </div>

                  {!selectedCampId ? (
                    <div className="text-center p-12 border border-dashed border-slate-200 rounded-xl text-slate-400">
                      <HelpCircle className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-semibold">Select a target Campaign to initialize the email outreach queue.</p>
                    </div>
                  ) : campaignLeads.length === 0 ? (
                    <div className="text-center p-12 border border-dashed border-slate-200 rounded-xl text-slate-400">
                      <AlertCircle className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-semibold">No prospects found in this campaign yet. Please extract leads first!</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Leads Queue Table */}
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                              <th className="p-3.5">Prospect / Company</th>
                              <th className="p-3.5">Email</th>
                              <th className="p-3.5">Status</th>
                              <th className="p-3.5 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {campaignLeads.map((lead, idx) => {
                              const leadStatus = emailStatuses[lead.id] || 'pending';
                              const isCurrentSending = currentSendingIndex === idx;
                              const hasEmail = !!lead.email;

                              return (
                                <tr 
                                  key={lead.id}
                                  className={`hover:bg-slate-50 transition-colors ${isCurrentSending ? "bg-blue-50/50" : ""}`}
                                >
                                  <td className="p-3.5">
                                    <div className="font-semibold text-slate-800">{lead.businessName}</div>
                                    <div className="text-[10px] text-slate-400">{lead.category} &bull; {lead.area}</div>
                                  </td>
                                  <td className="p-3.5">
                                    {hasEmail ? (
                                      <span className="font-mono text-slate-600">{lead.email}</span>
                                    ) : (
                                      <span className="text-slate-400 italic">No Email Found</span>
                                    )}
                                  </td>
                                  <td className="p-3.5">
                                    {leadStatus === 'pending' && (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-600 border border-slate-200">
                                        Pending
                                      </span>
                                    )}
                                    {leadStatus === 'sending' && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-blue-600 border border-blue-100">
                                        <RefreshCw className="h-3 w-3 animate-spin" />
                                        Sending
                                      </span>
                                    )}
                                    {leadStatus === 'success' && (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-600 border border-emerald-100">
                                        Sent via Gmail
                                      </span>
                                    )}
                                    {leadStatus === 'failed' && (
                                      <span 
                                        className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-50 text-rose-600 border border-rose-100 cursor-help"
                                        title={emailErrors[lead.id] || "Failed to dispatch email"}
                                      >
                                        Failed
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-3.5 text-right space-x-1.5 shrink-0 whitespace-nowrap">
                                    {activeTemplate && hasEmail && (
                                      <button
                                        onClick={() => setActivePreviewLeadId(activePreviewLeadId === lead.id ? null : lead.id)}
                                        className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-100 rounded transition-all cursor-pointer"
                                      >
                                        {activePreviewLeadId === lead.id ? "Hide Preview" : "Preview Pitch"}
                                      </button>
                                    )}
                                    {activeTemplate && hasEmail && leadStatus !== 'success' && (
                                      <button
                                        onClick={() => handleIndividualSend(lead, activeTemplate)}
                                        disabled={isCampaignRunning || leadStatus === 'sending'}
                                        className="p-1.5 bg-slate-100 text-slate-600 hover:text-white hover:bg-emerald-600 border border-slate-200 hover:border-emerald-500 rounded transition-all cursor-pointer inline-flex items-center justify-center shrink-0"
                                        title="Send via Gmail Now"
                                      >
                                        <Send className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Expandable Preview Pitch Panel */}
                      {activePreviewLeadId && activeTemplate && (
                        <AnimatePresence>
                          {(() => {
                            const pLead = campaignLeads.find(l => l.id === activePreviewLeadId);
                            if (!pLead) return null;
                            const previewSubj = interpolate(activeTemplate.subject || "Outbound Partnership Inquiry", pLead);
                            const previewBody = interpolate(activeTemplate.body, pLead);

                            return (
                              <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 10 }}
                                className="border border-blue-200 bg-blue-50/20 p-5 rounded-xl space-y-3.5 text-xs text-slate-700"
                              >
                                <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                                  <h4 className="font-bold text-slate-900">Personalized Email Preview for <span className="text-blue-700">"{pLead.businessName}"</span></h4>
                                  <button 
                                    onClick={() => setActivePreviewLeadId(null)}
                                    className="text-slate-400 hover:text-slate-600 font-bold"
                                  >
                                    ✕
                                  </button>
                                </div>
                                <div className="space-y-1.5">
                                  <div className="font-semibold text-[10px] text-slate-400 uppercase tracking-wider">Recipient:</div>
                                  <div className="font-mono bg-white p-2 border border-slate-200/60 rounded text-[11px] text-slate-700 font-semibold">{pLead.email}</div>
                                </div>
                                <div className="space-y-1.5">
                                  <div className="font-semibold text-[10px] text-slate-400 uppercase tracking-wider">Subject Line:</div>
                                  <div className="bg-white p-2 border border-slate-200/60 rounded font-semibold text-slate-800 text-[11.5px]">{previewSubj}</div>
                                </div>
                                <div className="space-y-1.5">
                                  <div className="font-semibold text-[10px] text-slate-400 uppercase tracking-wider">Email Content Preview:</div>
                                  <div className="bg-white p-3 border border-slate-200/60 rounded text-[11.5px] font-sans leading-relaxed text-slate-600 whitespace-pre-wrap max-h-64 overflow-y-auto">
                                    {previewBody}
                                  </div>
                                </div>
                              </motion.div>
                            );
                          })()}
                        </AnimatePresence>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Custom Delete Confirmation Modal */}
      <AnimatePresence>
        {tplToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setTplToDelete(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs"
            />
            
            <motion.div
              initial={{ scale: 0.95, y: 15, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 15, opacity: 0 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="relative bg-white border border-slate-200 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 text-left"
            >
              <div className="flex items-center gap-3 text-rose-600">
                <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center border border-rose-100 shrink-0">
                  <Trash className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Template?</h3>
                  <p className="text-xs text-slate-400">This action cannot be undone.</p>
                </div>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3">
                Are you sure you want to permanently delete template <span className="font-bold text-slate-800">"{tplToDelete.name}"</span>?
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setTplToDelete(null)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                  id="btn-confirm-delete-template"
                >
                  Delete Template
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

