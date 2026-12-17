export type UserRole =
  | 'super_admin'
  | 'gym_owner'
  | 'trainer'
  | 'receptionist'
  | 'member';

export type AuthScope = 'app' | 'super_admin';

export type AuthenticatedUser = {
  id: string;
  gym_id: string | null;
  gym_name?: string | null;
  email: string;
  full_name: string;
  role: UserRole;
  permissions: string[];
  phone?: string | null;
  is_email_verified?: boolean;
};

export type Tokens = {
  access_token: string;
  refresh_token: string;
  token_type: string;
};

export type AuthSession = {
  scope: AuthScope;
  user: AuthenticatedUser;
  tokens: Tokens;
};
