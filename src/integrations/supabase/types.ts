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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      chef_chats: {
        Row: {
          state: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          state?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          state?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      consent_records: {
        Row: {
          granted_at: string
          id: number
          provider: string
          purpose: string
          user_id: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          id?: number
          provider?: string
          purpose: string
          user_id: string
          withdrawn_at?: string | null
        }
        Update: {
          granted_at?: string
          id?: number
          provider?: string
          purpose?: string
          user_id?: string
          withdrawn_at?: string | null
        }
        Relationships: []
      }
      ingredient_exclusions: {
        Row: {
          ingredient_id: number
          saved_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ingredient_id: number
          saved_at?: string
          user_id: string
        }
        Update: {
          ingredient_id?: number
          saved_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ingredient_exclusions_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredients: {
        Row: {
          category: string
          id: number
          name: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          id?: number
          name: string
        }
        Update: {
          category?: string
          id?: number
          name?: string
        }
        Relationships: []
      }
      pantry_items: {
        Row: {
          added_at: string
          display_name: string
          expiration_date: string | null
          id: number
          ingredient_id: number
          request_id: string | null
          storage_location: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          display_name: string
          expiration_date?: string | null
          id?: number
          ingredient_id: number
          request_id?: string | null
          storage_location?: string
          user_id: string
        }
        Update: {
          added_at?: string
          display_name?: string
          expiration_date?: string | null
          id?: number
          ingredient_id?: number
          request_id?: string | null
          storage_location?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pantry_items_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          legacy_user_id: number | null
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          legacy_user_id?: number | null
          user_id: string
          username: string
        }
        Update: {
          created_at?: string
          legacy_user_id?: number | null
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      recipe_deliveries: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: number
          original_recipe_id: number
          recipient_id: string
          recipient_username: string
          sender_id: string
          sender_username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          id?: number
          original_recipe_id: number
          recipient_id: string
          recipient_username: string
          sender_id: string
          sender_username: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: number
          original_recipe_id?: number
          recipient_id?: string
          recipient_username?: string
          sender_id?: string
          sender_username?: string
        }
        Relationships: []
      }
      recipe_ingredients: {
        Row: {
          ingredient_id: number
          is_required: boolean
          recipe_id: number
        }
        ComputedFields: never
        Insert: {
          ingredient_id: number
          is_required?: boolean
          recipe_id: number
        }
        Update: {
          ingredient_id?: number
          is_required?: boolean
          recipe_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "recipe_ingredients_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_ingredients_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          cleanup_level: string | null
          effort_level: string | null
          est_cook_minutes: number
          id: number
          instructions: string
          is_archived: boolean
          source_type: string
          title: string
        }
        ComputedFields: never
        Insert: {
          cleanup_level?: string | null
          effort_level?: string | null
          est_cook_minutes: number
          id?: number
          instructions: string
          is_archived?: boolean
          source_type?: string
          title: string
        }
        Update: {
          cleanup_level?: string | null
          effort_level?: string | null
          est_cook_minutes?: number
          id?: number
          instructions?: string
          is_archived?: boolean
          source_type?: string
          title?: string
        }
        Relationships: []
      }
      saved_recipes: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: number
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          id?: number
          owner_id: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: number
          owner_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
  public: {
    Enums: {},
  },
} as const
