import { useState } from "react";
import { MessageTemplate } from "../types";
import { 
  Plus, Edit, Trash, FileText, Mail, MessageSquare, Link as LinkIcon,
  Save, Eye, ArrowRight, AlertCircle, Sparkles, Heart, ChevronDown
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface TemplateManagerProps {
  templates: MessageTemplate[];
  onAddTemplate: (template: Omit<MessageTemplate, 'id'> & { id?: string }) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
}

export default function TemplateManager({ 
  templates, 
  onAddTemplate, 
  onDeleteTemplate 
}: TemplateManagerProps) {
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

  // Placeholder helper
  const placeholders = [
    { code: "{businessName}", label: "Business Name" },
    { code: "{category}", label: "Industry Category" },
    { code: "{area}", label: "City / Area" },
    { code: "{phone}", label: "Phone Number" },
    { code: "{website}", label: "Website URL" },
  ];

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
      // Clear form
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

  // Channel helper styling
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8" id="templates-tab">
      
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
                  className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-700 text-xs font-semibold rounded"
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
                    placeholder="Type your message here... Use placesholders like {businessName} to personalize the content for each prospect."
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

      {/* Custom Delete Confirmation Modal */}
      <AnimatePresence>
        {tplToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setTplToDelete(null)}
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
