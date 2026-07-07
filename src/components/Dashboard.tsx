import { useEffect, useState } from "react";
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from "recharts";
import { 
  Users, Layers, Send, TrendingUp, RefreshCw, CheckCircle, 
  Mail, MessageSquare, Link, ChevronRight 
} from "lucide-react";
import { DashboardStats } from "../types";
import { motion } from "motion/react";

interface DashboardProps {
  onRefresh: () => void;
  stats: DashboardStats;
  loading: boolean;
}

export default function Dashboard({ onRefresh, stats, loading }: DashboardProps) {
  // Prep data for charts
  const statusData = [
    { name: "New Leads", value: stats.statusBreakdown.New, color: "#3b82f6" },
    { name: "Contacted", value: stats.statusBreakdown.Contacted, color: "#a855f7" },
    { name: "Interested", value: stats.statusBreakdown.Interested, color: "#f59e0b" },
    { name: "Not Interested", value: stats.statusBreakdown["Not Interested"], color: "#94a3b8" },
    { name: "Converted", value: stats.statusBreakdown.Converted, color: "#10b981" },
  ].filter(item => item.value > 0);

  const channelData = [
    { name: "Email", count: stats.channelBreakdown.Email, color: "#6366f1" },
    { name: "WhatsApp", count: stats.channelBreakdown.WhatsApp, color: "#22c55e" },
    { name: "LinkedIn", count: stats.channelBreakdown.LinkedIn, color: "#0077b5" },
  ].filter(item => item.count > 0);

  return (
    <div className="space-y-8" id="dashboard-tab">
      {/* Upper header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Agency Outreach Command Center</h1>
          <p className="text-sm text-slate-500 mt-1">Real-time tracking of lead acquisition and multi-channel marketing campaigns.</p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 rounded text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 hover:text-slate-900 transition-all shadow-sm active:scale-95 disabled:opacity-50"
          id="btn-refresh-dashboard"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Stats
        </button>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          {
            title: "Total Leads",
            value: stats.totalLeads,
            icon: Users,
            color: "text-blue-600 bg-blue-50 border-blue-100",
            desc: "Extracted business prospects"
          },
          {
            title: "Active Campaigns",
            value: stats.totalCampaigns,
            icon: Layers,
            color: "text-blue-600 bg-blue-50 border-blue-100",
            desc: "Target areas & industry queries"
          },
          {
            title: "Outreach Sent",
            value: stats.totalOutreachAttempts,
            icon: Send,
            color: "text-purple-600 bg-purple-50 border-purple-100",
            desc: "Delivered templates & pitches"
          },
          {
            title: "Conversion Rate",
            value: `${stats.conversionRate}%`,
            icon: TrendingUp,
            color: "text-emerald-600 bg-emerald-50 border-emerald-100",
            desc: "Prospects converted to clients"
          }
        ].map((card, i) => (
          <motion.div
            key={card.title}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: i * 0.05 }}
            className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col justify-between"
            id={`metric-card-${i}`}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{card.title}</p>
                <h3 className="text-3xl font-bold text-slate-900 mt-2 tracking-tight">{card.value}</h3>
              </div>
              <div className={`p-3 rounded border ${card.color}`}>
                <card.icon className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
              <span>{card.desc}</span>
              <ChevronRight className="h-3 w-3 text-slate-300" />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Lead Funnel breakdown */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm lg:col-span-2 flex flex-col"
          id="chart-card-funnel"
        >
          <div className="mb-6">
            <h3 className="font-semibold text-slate-900 text-lg">Lead Pipeline Funnel</h3>
            <p className="text-xs text-slate-400 mt-0.5">Prospect volume distribution across statuses</p>
          </div>
          <div className="h-80 w-full flex-grow">
            {stats.totalLeads === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400">
                <Users className="h-10 w-10 text-slate-300 mb-2" />
                <p className="text-sm">No lead data to display. Start by extracting some leads!</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  id="lead-pipeline-barchart"
                  data={[
                    { name: "New", value: stats.statusBreakdown.New },
                    { name: "Contacted", value: stats.statusBreakdown.Contacted },
                    { name: "Interested", value: stats.statusBreakdown.Interested },
                    { name: "Not Interested", value: stats.statusBreakdown["Not Interested"] },
                    { name: "Converted", value: stats.statusBreakdown.Converted },
                  ]}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: "#1e293b", borderRadius: "4px", border: "none", color: "#f8fafc" }}
                    labelClassName="font-semibold text-white text-xs"
                    itemStyle={{ fontSize: "11px", color: "#38bdf8" }}
                  />
                  <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                    <Cell fill="#3b82f6" />
                    <Cell fill="#a855f7" />
                    <Cell fill="#f59e0b" />
                    <Cell fill="#94a3b8" />
                    <Cell fill="#10b981" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* Channels distribution */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col"
          id="chart-card-channels"
        >
          <div className="mb-6">
            <h3 className="font-semibold text-slate-900 text-lg">Outreach Channels</h3>
            <p className="text-xs text-slate-400 mt-0.5">Interactive outreach methods split</p>
          </div>
          <div className="h-64 w-full flex-grow flex items-center justify-center relative">
            {stats.totalOutreachAttempts === 0 ? (
              <div className="text-center text-slate-400">
                <Send className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm">Launch outreach to populate channel chart</p>
              </div>
            ) : (
              <div className="w-full h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart id="outreach-channels-piechart">
                    <Pie
                      data={channelData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="count"
                    >
                      {channelData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: "#1e293b", borderRadius: "4px", border: "none", color: "#f8fafc" }}
                      itemStyle={{ fontSize: "11px" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                
                {/* Custom Legend */}
                <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
                  <span className="text-3xl font-extrabold text-slate-800">{stats.totalOutreachAttempts}</span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Total Sent</span>
                </div>
              </div>
            )}
          </div>
          {stats.totalOutreachAttempts > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
              {channelData.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="font-medium text-slate-700">{item.name}</span>
                  </div>
                  <span className="text-slate-400 font-medium">{item.count} attempts</span>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {/* Dynamic Activity/Outreach Status Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <h3 className="font-semibold text-slate-900 text-lg mb-4">Outreach Attempt Statuses</h3>
          <div className="space-y-3">
            {[
              { label: "Replied", count: stats.outreachStatusBreakdown.Replied, color: "bg-purple-500" },
              { label: "Delivered", count: stats.outreachStatusBreakdown.Delivered, color: "bg-emerald-500" },
              { label: "Sent", count: stats.outreachStatusBreakdown.Sent, color: "bg-teal-500" },
              { label: "Sending", count: stats.outreachStatusBreakdown.Sending, color: "bg-amber-500" },
              { label: "Draft", count: stats.outreachStatusBreakdown.Draft, color: "bg-slate-400" },
              { label: "Failed", count: stats.outreachStatusBreakdown.Failed, color: "bg-rose-500" },
            ].map((st) => {
              const maxVal = Math.max(...Object.values(stats.outreachStatusBreakdown), 1);
              const percent = (st.count / maxVal) * 100;
              return (
                <div key={st.label} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-600">{st.label}</span>
                    <span className="text-slate-900 font-semibold">{st.count}</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-50 rounded-full overflow-hidden">
                    <div 
                      className={`h-full ${st.color} transition-all duration-500`} 
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-slate-900 text-lg mb-1">Lead Conversion Funnel</h3>
            <p className="text-xs text-slate-400 mb-4">Percentage breakdown of prospects progressing from discovery to client.</p>
            <div className="space-y-4">
              {[
                { label: "Discovery (Total Extracted)", pct: 100, color: "bg-blue-50/50 text-blue-700", border: "border-blue-100" },
                { 
                  label: "Contacted Rate", 
                  pct: stats.totalLeads > 0 ? Math.round(((stats.statusBreakdown.Contacted + stats.statusBreakdown.Interested + stats.statusBreakdown.Converted) / stats.totalLeads) * 100) : 0, 
                  color: "bg-purple-50/30 text-purple-700", 
                  border: "border-purple-100" 
                },
                { 
                  label: "Interest Rate", 
                  pct: stats.totalLeads > 0 ? Math.round(((stats.statusBreakdown.Interested + stats.statusBreakdown.Converted) / stats.totalLeads) * 100) : 0, 
                  color: "bg-amber-50 text-amber-700", 
                  border: "border-amber-100" 
                },
                { 
                  label: "Conversion (Won Leads)", 
                  pct: stats.totalLeads > 0 ? Math.round((stats.statusBreakdown.Converted / stats.totalLeads) * 100) : 0, 
                  color: "bg-emerald-50 text-emerald-700", 
                  border: "border-emerald-100" 
                }
              ].map((fn, idx) => (
                <div key={fn.label} className={`flex items-center justify-between p-3 border rounded ${fn.color} ${fn.border}`}>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full bg-white shadow-sm border border-slate-100">{idx + 1}</span>
                    <span className="text-xs font-semibold">{fn.label}</span>
                  </div>
                  <span className="text-xs font-bold">{fn.pct}%</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-2 text-[10px] uppercase font-bold text-slate-400">
            <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />
            <span>Updates dynamically based on active CRM status toggles.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
