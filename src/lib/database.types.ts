export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      business_days: {
        Row: {
          closed_at: string | null
          date: string
          id: string
          opened_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          date?: string
          id?: string
          opened_at?: string
          status?: string
        }
        Update: {
          closed_at?: string | null
          date?: string
          id?: string
          opened_at?: string
          status?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          name_snapshot: string
          price_snapshot: number
          product_id: string | null
          qty: number
          staff_id: string | null
          tab_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name_snapshot: string
          price_snapshot: number
          product_id?: string | null
          qty?: number
          staff_id?: string | null
          tab_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name_snapshot?: string
          price_snapshot?: number
          product_id?: string | null
          qty?: number
          staff_id?: string | null
          tab_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_tab_id_fkey"
            columns: ["tab_id"]
            isOneToOne: false
            referencedRelation: "tab_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_tab_id_fkey"
            columns: ["tab_id"]
            isOneToOne: false
            referencedRelation: "tabs"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          business_day_id: string
          id: string
          method: string | null
          paid_at: string
          staff_id: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          business_day_id: string
          id?: string
          method?: string | null
          paid_at?: string
          staff_id?: string | null
          total: number
        }
        Update: {
          business_day_id?: string
          id?: string
          method?: string | null
          paid_at?: string
          staff_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "payments_business_day_id_fkey"
            columns: ["business_day_id"]
            isOneToOne: false
            referencedRelation: "business_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      print_jobs: {
        Row: {
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          is_reprint: boolean
          receipt_id: string
          requested_by: string | null
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          is_reprint: boolean
          receipt_id: string
          requested_by?: string | null
          sent_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          is_reprint?: boolean
          receipt_id?: string
          requested_by?: string | null
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "print_jobs_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "print_jobs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category_id: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          price: number
          serving_note: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          price: number
          serving_note?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          serving_note?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      receipt_counters: {
        Row: {
          last_seq: number
          receipt_date: string
        }
        ComputedFields: never
        Insert: {
          last_seq: number
          receipt_date: string
        }
        Update: {
          last_seq?: number
          receipt_date?: string
        }
        Relationships: []
      }
      receipt_printer: {
        Row: {
          id: boolean
          last_seen_at: string | null
          status_code: string | null
          token_hash: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          last_seen_at?: string | null
          status_code?: string | null
          token_hash?: string | null
        }
        Update: {
          id?: boolean
          last_seen_at?: string | null
          status_code?: string | null
          token_hash?: string | null
        }
        Relationships: []
      }
      receipts: {
        Row: {
          addressee: string | null
          amount: number | null
          created_at: string
          expires_at: string
          finalized_at: string | null
          id: string
          issued_by: string | null
          issuer_address: string | null
          issuer_name: string | null
          issuer_phone: string | null
          number: string | null
          payment_id: string
          receipt_date: string | null
          registration_number: string | null
          tax: number | null
          token: string
        }
        ComputedFields: never
        Insert: {
          addressee?: string | null
          amount?: number | null
          created_at?: string
          expires_at: string
          finalized_at?: string | null
          id?: string
          issued_by?: string | null
          issuer_address?: string | null
          issuer_name?: string | null
          issuer_phone?: string | null
          number?: string | null
          payment_id: string
          receipt_date?: string | null
          registration_number?: string | null
          tax?: number | null
          token: string
        }
        Update: {
          addressee?: string | null
          amount?: number | null
          created_at?: string
          expires_at?: string
          finalized_at?: string | null
          id?: string
          issued_by?: string | null
          issuer_address?: string | null
          issuer_name?: string | null
          issuer_phone?: string | null
          number?: string | null
          payment_id?: string
          receipt_date?: string | null
          registration_number?: string | null
          tax?: number | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipts_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payment_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_settings: {
        Row: {
          address: string
          id: boolean
          name: string
          phone: string
          registration_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          id?: boolean
          name: string
          phone: string
          registration_number?: string | null
          updated_at?: string
        }
        Update: {
          address?: string
          id?: boolean
          name?: string
          phone?: string
          registration_number?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      staff: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          is_active?: boolean
          name: string
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      tabs: {
        Row: {
          business_day_id: string
          created_at: string
          guest_name: string | null
          id: string
          payment_id: string | null
          seq: number
          status: string
        }
        ComputedFields: never
        Insert: {
          business_day_id: string
          created_at?: string
          guest_name?: string | null
          id?: string
          payment_id?: string | null
          seq?: number
          status?: never
        }
        Update: {
          business_day_id?: string
          created_at?: string
          guest_name?: string | null
          id?: string
          payment_id?: string | null
          seq?: number
          status?: never
        }
        Relationships: [
          {
            foreignKeyName: "tabs_business_day_id_fkey"
            columns: ["business_day_id"]
            isOneToOne: false
            referencedRelation: "business_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tabs_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payment_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tabs_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      payment_summaries: {
        Row: {
          business_day_id: string | null
          guest_labels: string[] | null
          id: string | null
          method: string | null
          paid_at: string | null
          staff_name: string | null
          tab_count: number | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "payments_business_day_id_fkey"
            columns: ["business_day_id"]
            isOneToOne: false
            referencedRelation: "business_days"
            referencedColumns: ["id"]
          },
        ]
      }
      tab_summaries: {
        Row: {
          business_day_id: string | null
          created_at: string | null
          guest_name: string | null
          id: string | null
          item_count: number | null
          last_ordered_at: string | null
          payment_id: string | null
          seq: number | null
          status: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "tabs_business_day_id_fkey"
            columns: ["business_day_id"]
            isOneToOne: false
            referencedRelation: "business_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tabs_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payment_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tabs_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      assert_printer_token: {
        Args: { printer_token: string }
        Returns: undefined
      }
      business_day_is_open: {
        Args: { target_business_day_id: string }
        Returns: boolean
      }
      current_business_date: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      expire_print_jobs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      finalize_receipt: {
        Args: { addressee: string; receipt_token: string }
        Returns: string
      }
      get_receipt: {
        Args: { receipt_token: string }
        Returns: {
          addressee: string
          amount: number
          expires_at: string
          finalized: boolean
          issuer_address: string
          issuer_name: string
          issuer_phone: string
          number: string
          receipt_date: string
          registration_number: string
          tax: number
        }[]
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      issue_printer_token: { Args: Record<PropertyKey, never>; Returns: string }
      issue_receipt: { Args: { target_payment_id: string }; Returns: string }
      print_receipt: {
        Args: { addressee?: string; target_payment_id: string }
        Returns: string
      }
      printer_finish_job: {
        Args: { job_id: string; printer_token: string; result_code: string }
        Returns: undefined
      }
      printer_poll: {
        Args: { printer_status: string; printer_token: string }
        Returns: string
      }
      printer_take_job: {
        Args: { job_id: string; printer_token: string }
        Returns: {
          addressee: string
          amount: number
          is_reprint: boolean
          issuer_address: string
          issuer_name: string
          issuer_phone: string
          number: string
          receipt_date: string
          registration_number: string
          tax: number
        }[]
      }
      product_is_used: { Args: { target_product_id: string }; Returns: boolean }
      receipt_amount: { Args: { target_payment_id: string }; Returns: number }
      receipt_tax: { Args: { amount: number }; Returns: number }
      reorder_categories: {
        Args: { category_ids: string[] }
        Returns: undefined
      }
      reorder_products: { Args: { product_ids: string[] }; Returns: undefined }
      sales_by_day: {
        Args: { from_date: string; to_date: string }
        Returns: {
          avg_per_tab: number
          business_date: string
          business_day_id: string
          item_count: number
          status: string
          tab_count: number
          total: number
        }[]
      }
      sales_by_hour: {
        Args: { from_date: string; to_date: string }
        Returns: {
          hour: number
          qty: number
          total: number
        }[]
      }
      sales_by_product: {
        Args: { from_date: string; to_date: string }
        Returns: {
          category: string
          name: string
          product_id: string
          qty: number
          total: number
        }[]
      }
      sales_items: {
        Args: { from_date: string; to_date: string }
        Returns: {
          amount: number
          business_date: string
          category: string
          guest_name: string
          item_id: string
          item_name: string
          ordered_at: string
          price: number
          qty: number
          staff_name: string
          tab_id: string
          tab_seq: number
          tab_status: string
        }[]
      }
      set_staff_active: {
        Args: { active: boolean; target_staff_id: string }
        Returns: undefined
      }
      set_staff_role: {
        Args: { new_role: string; target_staff_id: string }
        Returns: undefined
      }
      settle_tabs: {
        Args: { payment_method?: string; tab_ids: string[] }
        Returns: string
      }
      staff_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          id: string
          is_active: boolean
          name: string
          role: string
        }[]
      }
      tab_business_day_is_open: {
        Args: { target_tab_id: string }
        Returns: boolean
      }
      tab_is_empty: { Args: { target_tab_id: string }; Returns: boolean }
      void_payment: { Args: { payment_id: string }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
