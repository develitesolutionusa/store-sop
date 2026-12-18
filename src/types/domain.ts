export type Role = 'super_admin' | 'admin' | 'employee';
export type Plan = 'basic' | 'pro' | 'premium';
export type CompanyStatus = 'active' | 'paused';
export type TaskStatus = 'on_time' | 'late' | 'missed' | 'pending';

export interface Company {
  id: string;
  name: string;
  plan: Plan;
  status: CompanyStatus;
  admin_email: string;
  timezone: string;
  grace_minutes: number;
  undo_minutes: number;
  day_cutoff_hours: number;
  notice: string | null;
  notice_at: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  company_id: string | null;
  role: Role;
  full_name: string;
  email: string;
  is_active: boolean;
  created_at: string;
}

export interface Checklist {
  id: string;
  company_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Task {
  id: string;
  company_id: string;
  checklist_id: string;
  title: string;
  instructions: string | null;
  scheduled_time: string; // HH:MM:SS or HH:MM
  days_of_week: number[]; // 0 = Sunday .. 6 = Saturday
  requires_note: boolean;
  requires_photo: boolean;
  sort_order: number;
  archived_on: string | null; // YYYY-MM-DD
  created_at: string;
  updated_at: string;
}

export interface TaskCompletion {
  id: string;
  company_id: string;
  task_id: string;
  completed_by: string;
  completed_by_name_snapshot: string;
  store_date: string; // YYYY-MM-DD
  scheduled_time_snapshot: string;
  task_title_snapshot: string;
  completed_at: string;
  minutes_after_scheduled: number;
  note: string | null;
  photo_path: string | null;
  undone_at: string | null;
  undone_by: string | null;
}

export interface AuditLog {
  id: string;
  company_id: string | null;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface UserContext {
  user_id: string;
  role: Role;
  full_name: string;
  email: string;
  is_active: boolean;
  company: Company | null;
}

export interface PlatformOverviewRow {
  company_id: string;
  employees: number;
  done_today: number;
  last_checkoff: string | null;
}

export interface CodeCardPayload {
  title: string;
  fullName: string;
  email: string;
  code: string;
  companyName: string;
}
