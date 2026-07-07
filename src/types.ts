export interface OutreachAttempt {
  id: string;
  timestamp: string;
  channel: 'Email' | 'WhatsApp' | 'LinkedIn';
  templateName?: string;
  messageContent: string;
  status: 'Draft' | 'Sending' | 'Sent' | 'Failed' | 'Delivered' | 'Replied';
  errorMessage?: string;
}

export interface AIInsight {
  painPoints: string[];
  elevatorPitch: string;
  suggestedHook: string;
  outreachIdea: string;
}

export interface Lead {
  id: string;
  businessName: string;
  category: string;
  area: string;
  address?: string;
  website?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  status: 'New' | 'Contacted' | 'Interested' | 'Not Interested' | 'Converted';
  notes?: string;
  sourceQuery: string;
  createdAt: string;
  outreachHistory: OutreachAttempt[];
  aiInsight?: AIInsight;
}

export interface Campaign {
  id: string;
  name: string;
  businessType: string;
  area: string;
  status: 'Draft' | 'Extracting' | 'Ready' | 'Sending' | 'Completed' | 'Failed';
  leadsCount: number;
  contactedCount: number;
  interestedCount: number;
  convertedCount: number;
  createdAt: string;
  leads: string[]; // List of lead IDs associated with this campaign
  leadsLimit?: number;
  requiresEmail?: boolean;
  requiresWebsite?: boolean;
  requiresWhatsapp?: boolean;
}

export interface MessageTemplate {
  id: string;
  name: string;
  subject?: string;
  body: string;
  channel: 'Email' | 'WhatsApp' | 'LinkedIn';
}

export interface DashboardStats {
  totalLeads: number;
  totalCampaigns: number;
  totalOutreachAttempts: number;
  conversionRate: number;
  statusBreakdown: {
    New: number;
    Contacted: number;
    Interested: number;
    'Not Interested': number;
    Converted: number;
  };
  channelBreakdown: {
    Email: number;
    WhatsApp: number;
    LinkedIn: number;
  };
  outreachStatusBreakdown: {
    Draft: number;
    Sending: number;
    Sent: number;
    Failed: number;
    Delivered: number;
    Replied: number;
  };
}
