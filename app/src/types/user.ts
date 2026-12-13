export interface User {
  id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Growth Strategist' | 'Research Agent' | 'Viewer';
  status: 'Active' | 'Pending OTP' | 'Inactive';
  last_login?: string;
  created_at: string;
}

export interface ActivityLogEntry {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: string;
  action: string;
  details: string;
  timestamp: string;
}
