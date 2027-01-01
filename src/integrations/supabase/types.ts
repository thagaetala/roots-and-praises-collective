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
      ai_generation_logs: {
        Row: {
          created_at: string
          family_id: string
          id: string
          model_name: string
          story_id: string | null
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          family_id: string
          id?: string
          model_name: string
          story_id?: string | null
          triggered_by?: string | null
        }
        Update: {
          created_at?: string
          family_id?: string
          id?: string
          model_name?: string
          story_id?: string | null
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_generation_logs_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_generation_logs_family_id_story_id_fkey"
            columns: ["family_id", "story_id"]
            isOneToOne: false
            referencedRelation: "family_stories"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "ai_generation_logs_triggered_by_fkey"
            columns: ["triggered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      albums: {
        Row: {
          created_at: string
          created_by: string
          description: string
          family_id: string
          id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string
          family_id: string
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          family_id?: string
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "albums_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "albums_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          family_id: string
          id: string
          record_id: string
          summary: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          family_id: string
          id?: string
          record_id: string
          summary?: string
          table_name: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          family_id?: string
          id?: string
          record_id?: string
          summary?: string
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      certainty_levels: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      clan_affiliation_types: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      clan_profiles: {
        Row: {
          ancestral_village: string
          clan_branch: string
          clan_description: string
          clan_name: string
          created_at: string
          ethnic_group: string
          family_id: string
          id: string
          language_code: string | null
          origin_story: string
          province: string
          totem: string
          traditional_leadership: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ancestral_village?: string
          clan_branch?: string
          clan_description?: string
          clan_name?: string
          created_at?: string
          ethnic_group?: string
          family_id: string
          id?: string
          language_code?: string | null
          origin_story?: string
          province?: string
          totem?: string
          traditional_leadership?: string
          updated_at?: string
        }
        Update: {
          ancestral_village?: string
          clan_branch?: string
          clan_description?: string
          clan_name?: string
          created_at?: string
          ethnic_group?: string
          family_id?: string
          id?: string
          language_code?: string | null
          origin_story?: string
          province?: string
          totem?: string
          traditional_leadership?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_profiles_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clan_profiles_language_code_fkey"
            columns: ["language_code"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["code"]
          },
        ]
      }
      clan_surname_variants: {
        Row: {
          clan_profile_id: string
          created_at: string
          family_id: string
          id: string
          surname_variant: string
        }
        ComputedFields: never
        Insert: {
          clan_profile_id: string
          created_at?: string
          family_id: string
          id?: string
          surname_variant: string
        }
        Update: {
          clan_profile_id?: string
          created_at?: string
          family_id?: string
          id?: string
          surname_variant?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_surname_variants_family_id_clan_profile_id_fkey"
            columns: ["family_id", "clan_profile_id"]
            isOneToOne: false
            referencedRelation: "clan_profiles"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "clan_surname_variants_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      date_precisions: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      families: {
        Row: {
          country_code: string
          cover_image_url: string | null
          cover_storage_path: string | null
          created_at: string
          created_by: string
          deletion_started_at: string | null
          description: string
          id: string
          motto: string
          surname: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string
          cover_image_url?: string | null
          cover_storage_path?: string | null
          created_at?: string
          created_by: string
          deletion_started_at?: string | null
          description?: string
          id?: string
          motto?: string
          surname?: string
          updated_at?: string
        }
        Update: {
          country_code?: string
          cover_image_url?: string | null
          cover_storage_path?: string | null
          created_at?: string
          created_by?: string
          deletion_started_at?: string | null
          description?: string
          id?: string
          motto?: string
          surname?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "families_country_code_fkey"
            columns: ["country_code"]
            isOneToOne: false
            referencedRelation: "jurisdictions"
            referencedColumns: ["country_code"]
          },
          {
            foreignKeyName: "families_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      family_gatherings: {
        Row: {
          album_id: string | null
          contribution_target_amount: number | null
          created_at: string
          created_by: string | null
          currency: string
          description: string
          end_date: string | null
          family_id: string
          host_family_label: string
          host_person_id: string | null
          host_user_id: string | null
          id: string
          payment_instructions: string
          programme: string
          show_individual_amounts: boolean
          start_date: string | null
          start_time: string
          status: string
          theme_or_motto: string
          title: string
          updated_at: string
          venue_address: string
          venue_name: string
        }
        ComputedFields: never
        Insert: {
          album_id?: string | null
          contribution_target_amount?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          end_date?: string | null
          family_id: string
          host_family_label?: string
          host_person_id?: string | null
          host_user_id?: string | null
          id?: string
          payment_instructions?: string
          programme?: string
          show_individual_amounts?: boolean
          start_date?: string | null
          start_time?: string
          status?: string
          theme_or_motto?: string
          title: string
          updated_at?: string
          venue_address?: string
          venue_name?: string
        }
        Update: {
          album_id?: string | null
          contribution_target_amount?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          end_date?: string | null
          family_id?: string
          host_family_label?: string
          host_person_id?: string | null
          host_user_id?: string | null
          id?: string
          payment_instructions?: string
          programme?: string
          show_individual_amounts?: boolean
          start_date?: string | null
          start_time?: string
          status?: string
          theme_or_motto?: string
          title?: string
          updated_at?: string
          venue_address?: string
          venue_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_gatherings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_gatherings_family_id_album_id_fkey"
            columns: ["family_id", "album_id"]
            isOneToOne: false
            referencedRelation: "albums"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "family_gatherings_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_gatherings_family_id_host_person_id_fkey"
            columns: ["family_id", "host_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "family_gatherings_family_id_host_user_id_fkey"
            columns: ["family_id", "host_user_id"]
            isOneToOne: false
            referencedRelation: "family_roles"
            referencedColumns: ["family_id", "user_id"]
          },
        ]
      }
      family_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          created_by: string
          expires_at: string
          family_id: string
          id: string
          invited_email: string | null
          person_id: string | null
          role: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by: string
          expires_at?: string
          family_id: string
          id?: string
          invited_email?: string | null
          person_id?: string | null
          role?: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          family_id?: string
          id?: string
          invited_email?: string | null
          person_id?: string | null
          role?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_invites_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_invites_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_invites_person_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      family_roles: {
        Row: {
          created_at: string
          family_id: string
          id: string
          person_id: string | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          family_id: string
          id?: string
          person_id?: string | null
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          family_id?: string
          id?: string
          person_id?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_roles_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_roles_person_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "family_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      family_stories: {
        Row: {
          created_at: string
          created_by: string
          family_id: string
          id: string
          story_content: string
          story_origin_code: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          family_id: string
          id?: string
          story_content: string
          story_origin_code?: string
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          family_id?: string
          id?: string
          story_content?: string
          story_origin_code?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_stories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_stories_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_stories_story_origin_code_fkey"
            columns: ["story_origin_code"]
            isOneToOne: false
            referencedRelation: "story_origins"
            referencedColumns: ["code"]
          },
        ]
      }
      gathering_contributions: {
        Row: {
          amount: number | null
          confirmed_at: string | null
          confirmed_by: string | null
          contribution_kind: string
          contributor_name: string
          contributor_person_id: string | null
          contributor_user_id: string | null
          created_at: string
          family_id: string
          gathering_id: string
          id: string
          item_title: string
          payment_method: string
          reference_note: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          contribution_kind?: string
          contributor_name: string
          contributor_person_id?: string | null
          contributor_user_id?: string | null
          created_at?: string
          family_id: string
          gathering_id: string
          id?: string
          item_title?: string
          payment_method?: string
          reference_note?: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          contribution_kind?: string
          contributor_name?: string
          contributor_person_id?: string | null
          contributor_user_id?: string | null
          created_at?: string
          family_id?: string
          gathering_id?: string
          id?: string
          item_title?: string
          payment_method?: string
          reference_note?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gathering_contributions_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gathering_contributions_contributor_user_id_fkey"
            columns: ["contributor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gathering_contributions_family_id_contributor_person_id_fkey"
            columns: ["family_id", "contributor_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "gathering_contributions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gathering_contributions_family_id_gathering_id_fkey"
            columns: ["family_id", "gathering_id"]
            isOneToOne: false
            referencedRelation: "family_gatherings"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      gathering_rsvps: {
        Row: {
          attendee_name: string
          created_at: string
          family_id: string
          gathering_id: string
          guest_count: number
          id: string
          notes: string
          person_id: string | null
          rsvp_status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attendee_name: string
          created_at?: string
          family_id: string
          gathering_id: string
          guest_count?: number
          id?: string
          notes?: string
          person_id?: string | null
          rsvp_status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attendee_name?: string
          created_at?: string
          family_id?: string
          gathering_id?: string
          guest_count?: number
          id?: string
          notes?: string
          person_id?: string | null
          rsvp_status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gathering_rsvps_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gathering_rsvps_family_id_gathering_id_fkey"
            columns: ["family_id", "gathering_id"]
            isOneToOne: false
            referencedRelation: "family_gatherings"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "gathering_rsvps_family_id_person_id_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "gathering_rsvps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      jurisdictions: {
        Row: {
          country_code: string
          country_name: string
          minor_age_threshold: number
        }
        ComputedFields: never
        Insert: {
          country_code: string
          country_name: string
          minor_age_threshold?: number
        }
        Update: {
          country_code?: string
          country_name?: string
          minor_age_threshold?: number
        }
        Relationships: []
      }
      languages: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      media: {
        Row: {
          album_id: string | null
          caption: string
          contributor_id: string
          created_at: string
          date_precision_code: string
          description: string
          event_day: number | null
          event_month: number | null
          event_year: number | null
          family_id: string
          file_size_bytes: number | null
          id: string
          media_type: string
          mime_type: string
          person_id: string | null
          recording_date: string | null
          sort_date: string | null
          storage_path: string
          thumb_storage_path: string | null
          title: string
          updated_at: string
          uploaded_by: string
          web_storage_path: string
        }
        ComputedFields: never
        Insert: {
          album_id?: string | null
          caption?: string
          contributor_id: string
          created_at?: string
          date_precision_code?: string
          description?: string
          event_day?: number | null
          event_month?: number | null
          event_year?: number | null
          family_id: string
          file_size_bytes?: number | null
          id?: string
          media_type: string
          mime_type?: string
          person_id?: string | null
          recording_date?: string | null
          sort_date?: string | null
          storage_path: string
          thumb_storage_path?: string | null
          title?: string
          updated_at?: string
          uploaded_by: string
          web_storage_path: string
        }
        Update: {
          album_id?: string | null
          caption?: string
          contributor_id?: string
          created_at?: string
          date_precision_code?: string
          description?: string
          event_day?: number | null
          event_month?: number | null
          event_year?: number | null
          family_id?: string
          file_size_bytes?: number | null
          id?: string
          media_type?: string
          mime_type?: string
          person_id?: string | null
          recording_date?: string | null
          sort_date?: string | null
          storage_path?: string
          thumb_storage_path?: string | null
          title?: string
          updated_at?: string
          uploaded_by?: string
          web_storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_album_fkey"
            columns: ["family_id", "album_id"]
            isOneToOne: false
            referencedRelation: "albums"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "media_contributor_id_fkey"
            columns: ["contributor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_date_precision_code_fkey"
            columns: ["date_precision_code"]
            isOneToOne: false
            referencedRelation: "date_precisions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "media_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_person_tags: {
        Row: {
          family_id: string
          media_id: string
          person_id: string
        }
        ComputedFields: never
        Insert: {
          family_id: string
          media_id: string
          person_id: string
        }
        Update: {
          family_id?: string
          media_id?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_person_tags_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_person_tags_family_id_media_id_fkey"
            columns: ["family_id", "media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "media_person_tags_family_id_person_id_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      oral_histories: {
        Row: {
          contributor_id: string
          created_at: string
          created_by: string
          date_precision_code: string
          description: string
          era_day: number | null
          era_month: number | null
          era_year: number | null
          family_id: string
          id: string
          language_code: string | null
          media_id: string | null
          person_id: string | null
          recorded_location: string
          recording_date: string | null
          sort_date: string | null
          source_type_code: string
          storyteller_person_id: string | null
          summary: string
          title: string
          transcript: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contributor_id: string
          created_at?: string
          created_by: string
          date_precision_code?: string
          description?: string
          era_day?: number | null
          era_month?: number | null
          era_year?: number | null
          family_id: string
          id?: string
          language_code?: string | null
          media_id?: string | null
          person_id?: string | null
          recorded_location?: string
          recording_date?: string | null
          sort_date?: string | null
          source_type_code?: string
          storyteller_person_id?: string | null
          summary?: string
          title: string
          transcript?: string
          updated_at?: string
        }
        Update: {
          contributor_id?: string
          created_at?: string
          created_by?: string
          date_precision_code?: string
          description?: string
          era_day?: number | null
          era_month?: number | null
          era_year?: number | null
          family_id?: string
          id?: string
          language_code?: string | null
          media_id?: string | null
          person_id?: string | null
          recorded_location?: string
          recording_date?: string | null
          sort_date?: string | null
          source_type_code?: string
          storyteller_person_id?: string | null
          summary?: string
          title?: string
          transcript?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "oral_histories_contributor_id_fkey"
            columns: ["contributor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oral_histories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oral_histories_date_precision_code_fkey"
            columns: ["date_precision_code"]
            isOneToOne: false
            referencedRelation: "date_precisions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "oral_histories_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oral_histories_language_code_fkey"
            columns: ["language_code"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "oral_histories_media_fkey"
            columns: ["family_id", "media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "oral_histories_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oral_histories_source_type_code_fkey"
            columns: ["source_type_code"]
            isOneToOne: false
            referencedRelation: "source_types"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "oral_histories_storyteller_fkey"
            columns: ["family_id", "storyteller_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      oral_history_persons: {
        Row: {
          family_id: string
          oral_history_id: string
          person_id: string
        }
        ComputedFields: never
        Insert: {
          family_id: string
          oral_history_id: string
          person_id: string
        }
        Update: {
          family_id?: string
          oral_history_id?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oral_history_persons_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oral_history_persons_family_id_oral_history_id_fkey"
            columns: ["family_id", "oral_history_id"]
            isOneToOne: false
            referencedRelation: "oral_histories"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "oral_history_persons_family_id_person_id_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      parent_child_links: {
        Row: {
          certainty_code: string
          child_person_id: string
          created_at: string
          family_id: string
          id: string
          parent_person_id: string
          parentage_type_code: string
          source_notes: string
          union_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          certainty_code?: string
          child_person_id: string
          created_at?: string
          family_id: string
          id?: string
          parent_person_id: string
          parentage_type_code?: string
          source_notes?: string
          union_id?: string | null
          updated_at?: string
        }
        Update: {
          certainty_code?: string
          child_person_id?: string
          created_at?: string
          family_id?: string
          id?: string
          parent_person_id?: string
          parentage_type_code?: string
          source_notes?: string
          union_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_child_links_certainty_code_fkey"
            columns: ["certainty_code"]
            isOneToOne: false
            referencedRelation: "certainty_levels"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "parent_child_links_family_id_child_person_id_fkey"
            columns: ["family_id", "child_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "parent_child_links_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_child_links_family_id_parent_person_id_fkey"
            columns: ["family_id", "parent_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "parent_child_links_family_id_union_id_fkey"
            columns: ["family_id", "union_id"]
            isOneToOne: false
            referencedRelation: "unions"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "parent_child_links_parent_in_union"
            columns: ["union_id", "parent_person_id"]
            isOneToOne: false
            referencedRelation: "union_partners"
            referencedColumns: ["union_id", "person_id"]
          },
          {
            foreignKeyName: "parent_child_links_parentage_type_code_fkey"
            columns: ["parentage_type_code"]
            isOneToOne: false
            referencedRelation: "parentage_types"
            referencedColumns: ["code"]
          },
        ]
      }
      parentage_types: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      person_clan_affiliations: {
        Row: {
          affiliation_type_code: string | null
          clan_profile_id: string
          created_at: string
          family_id: string
          id: string
          person_id: string
        }
        ComputedFields: never
        Insert: {
          affiliation_type_code?: string | null
          clan_profile_id: string
          created_at?: string
          family_id: string
          id?: string
          person_id: string
        }
        Update: {
          affiliation_type_code?: string | null
          clan_profile_id?: string
          created_at?: string
          family_id?: string
          id?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_clan_affiliations_affiliation_type_code_fkey"
            columns: ["affiliation_type_code"]
            isOneToOne: false
            referencedRelation: "clan_affiliation_types"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "person_clan_affiliations_family_id_clan_profile_id_fkey"
            columns: ["family_id", "clan_profile_id"]
            isOneToOne: false
            referencedRelation: "clan_profiles"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "person_clan_affiliations_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_clan_affiliations_family_id_person_id_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      person_cultural_affiliations: {
        Row: {
          affiliation_label: string
          created_at: string
          family_id: string
          id: string
          language_code: string | null
          person_id: string
        }
        ComputedFields: never
        Insert: {
          affiliation_label: string
          created_at?: string
          family_id: string
          id?: string
          language_code?: string | null
          person_id: string
        }
        Update: {
          affiliation_label?: string
          created_at?: string
          family_id?: string
          id?: string
          language_code?: string | null
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_cultural_affiliations_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_cultural_affiliations_family_id_person_id_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "person_cultural_affiliations_language_code_fkey"
            columns: ["language_code"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["code"]
          },
        ]
      }
      person_duplicate_dismissals: {
        Row: {
          created_at: string
          dismissed_by: string | null
          family_id: string
          id: string
          person_a_id: string
          person_b_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dismissed_by?: string | null
          family_id: string
          id?: string
          person_a_id: string
          person_b_id: string
        }
        Update: {
          created_at?: string
          dismissed_by?: string | null
          family_id?: string
          id?: string
          person_a_id?: string
          person_b_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_duplicate_dismissals_dismissed_by_fkey"
            columns: ["dismissed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_duplicate_dismissals_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_duplicate_dismissals_family_id_person_a_id_fkey"
            columns: ["family_id", "person_a_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "person_duplicate_dismissals_family_id_person_b_id_fkey"
            columns: ["family_id", "person_b_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      persons: {
        Row: {
          avatar_storage_path: string | null
          biography: string
          birth_date: string | null
          birth_day: number | null
          birth_month: number | null
          birth_place: string
          birth_precision_code: string
          birth_sort_date: string | null
          birth_year: number | null
          clan_description: string
          clan_name: string
          country_code: string | null
          created_at: string
          death_date: string | null
          death_day: number | null
          death_month: number | null
          death_precision_code: string
          death_sort_date: string | null
          death_year: number | null
          ethnic_group: string
          family_id: string
          full_name: string
          gedcom_uid: string | null
          gender: string
          home_village: string
          id: string
          is_living: boolean
          maiden_surname: string
          married_surname: string
          minor_override: boolean | null
          phone_number: string
          praise_name: string
          profile_photo_url: string | null
          province: string
          resting_place: string
          surname: string
          town_city: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_storage_path?: string | null
          biography?: string
          birth_date?: string | null
          birth_day?: number | null
          birth_month?: number | null
          birth_place?: string
          birth_precision_code?: string
          birth_sort_date?: string | null
          birth_year?: number | null
          clan_description?: string
          clan_name?: string
          country_code?: string | null
          created_at?: string
          death_date?: string | null
          death_day?: number | null
          death_month?: number | null
          death_precision_code?: string
          death_sort_date?: string | null
          death_year?: number | null
          ethnic_group?: string
          family_id: string
          full_name: string
          gedcom_uid?: string | null
          gender?: string
          home_village?: string
          id?: string
          is_living?: boolean
          maiden_surname?: string
          married_surname?: string
          minor_override?: boolean | null
          phone_number?: string
          praise_name?: string
          profile_photo_url?: string | null
          province?: string
          resting_place?: string
          surname?: string
          town_city?: string
          updated_at?: string
        }
        Update: {
          avatar_storage_path?: string | null
          biography?: string
          birth_date?: string | null
          birth_day?: number | null
          birth_month?: number | null
          birth_place?: string
          birth_precision_code?: string
          birth_sort_date?: string | null
          birth_year?: number | null
          clan_description?: string
          clan_name?: string
          country_code?: string | null
          created_at?: string
          death_date?: string | null
          death_day?: number | null
          death_month?: number | null
          death_precision_code?: string
          death_sort_date?: string | null
          death_year?: number | null
          ethnic_group?: string
          family_id?: string
          full_name?: string
          gedcom_uid?: string | null
          gender?: string
          home_village?: string
          id?: string
          is_living?: boolean
          maiden_surname?: string
          married_surname?: string
          minor_override?: boolean | null
          phone_number?: string
          praise_name?: string
          profile_photo_url?: string | null
          province?: string
          resting_place?: string
          surname?: string
          town_city?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "persons_birth_precision_code_fkey"
            columns: ["birth_precision_code"]
            isOneToOne: false
            referencedRelation: "date_precisions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "persons_country_code_fkey"
            columns: ["country_code"]
            isOneToOne: false
            referencedRelation: "jurisdictions"
            referencedColumns: ["country_code"]
          },
          {
            foreignKeyName: "persons_death_precision_code_fkey"
            columns: ["death_precision_code"]
            isOneToOne: false
            referencedRelation: "date_precisions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "persons_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      praise_poetry: {
        Row: {
          audio_media_id: string | null
          clan_profile_id: string | null
          content: string
          created_at: string
          created_by: string
          family_id: string
          id: string
          language_code: string | null
          person_id: string | null
          poetry_type: string
          reciter_label: string | null
          reciter_person_id: string | null
          source_type_code: string
          title: string
          translation_text: string
          updated_at: string
          vernacular_text: string
        }
        ComputedFields: never
        Insert: {
          audio_media_id?: string | null
          clan_profile_id?: string | null
          content?: string
          created_at?: string
          created_by: string
          family_id: string
          id?: string
          language_code?: string | null
          person_id?: string | null
          poetry_type?: string
          reciter_label?: string | null
          reciter_person_id?: string | null
          source_type_code?: string
          title: string
          translation_text?: string
          updated_at?: string
          vernacular_text?: string
        }
        Update: {
          audio_media_id?: string | null
          clan_profile_id?: string | null
          content?: string
          created_at?: string
          created_by?: string
          family_id?: string
          id?: string
          language_code?: string | null
          person_id?: string | null
          poetry_type?: string
          reciter_label?: string | null
          reciter_person_id?: string | null
          source_type_code?: string
          title?: string
          translation_text?: string
          updated_at?: string
          vernacular_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "praise_poetry_audio_fkey"
            columns: ["family_id", "audio_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "praise_poetry_clan_fkey"
            columns: ["family_id", "clan_profile_id"]
            isOneToOne: false
            referencedRelation: "clan_profiles"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "praise_poetry_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "praise_poetry_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "praise_poetry_language_code_fkey"
            columns: ["language_code"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "praise_poetry_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "praise_poetry_reciter_fkey"
            columns: ["family_id", "reciter_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "praise_poetry_source_type_code_fkey"
            columns: ["source_type_code"]
            isOneToOne: false
            referencedRelation: "source_types"
            referencedColumns: ["code"]
          },
        ]
      }
      profiles: {
        Row: {
          auth_user_id: string | null
          avatar_storage_path: string | null
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          avatar_storage_path?: string | null
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          avatar_storage_path?: string | null
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      relationships: {
        Row: {
          certainty: string
          created_at: string
          family_id: string
          id: string
          notes: string
          person_id: string
          related_person_id: string
          relationship_subtype: string
          relationship_type: string
        }
        ComputedFields: never
        Insert: {
          certainty?: string
          created_at?: string
          family_id: string
          id?: string
          notes?: string
          person_id: string
          related_person_id: string
          relationship_subtype?: string
          relationship_type: string
        }
        Update: {
          certainty?: string
          created_at?: string
          family_id?: string
          id?: string
          notes?: string
          person_id?: string
          related_person_id?: string
          relationship_subtype?: string
          relationship_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "relationships_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relationships_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relationships_related_person_id_fkey"
            columns: ["related_person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
        ]
      }
      source_types: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      story_origins: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      timeline_event_persons: {
        Row: {
          family_id: string
          person_id: string
          timeline_event_id: string
        }
        ComputedFields: never
        Insert: {
          family_id: string
          person_id: string
          timeline_event_id: string
        }
        Update: {
          family_id?: string
          person_id?: string
          timeline_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timeline_event_persons_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_event_persons_family_id_person_id_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "timeline_event_persons_family_id_timeline_event_id_fkey"
            columns: ["family_id", "timeline_event_id"]
            isOneToOne: false
            referencedRelation: "timeline_events"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      timeline_events: {
        Row: {
          created_at: string
          created_by: string
          date_precision_code: string
          description: string
          event_date: string | null
          event_day: number | null
          event_month: number | null
          event_type: string
          event_year: number | null
          family_id: string
          id: string
          location: string
          media_id: string | null
          oral_history_id: string | null
          person_id: string | null
          sort_date: string | null
          source_type_code: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          date_precision_code?: string
          description?: string
          event_date?: string | null
          event_day?: number | null
          event_month?: number | null
          event_type?: string
          event_year?: number | null
          family_id: string
          id?: string
          location?: string
          media_id?: string | null
          oral_history_id?: string | null
          person_id?: string | null
          sort_date?: string | null
          source_type_code?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          date_precision_code?: string
          description?: string
          event_date?: string | null
          event_day?: number | null
          event_month?: number | null
          event_type?: string
          event_year?: number | null
          family_id?: string
          id?: string
          location?: string
          media_id?: string | null
          oral_history_id?: string | null
          person_id?: string | null
          sort_date?: string | null
          source_type_code?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "timeline_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_events_date_precision_code_fkey"
            columns: ["date_precision_code"]
            isOneToOne: false
            referencedRelation: "date_precisions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "timeline_events_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_events_media_fkey"
            columns: ["family_id", "media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "timeline_events_oral_history_fkey"
            columns: ["family_id", "oral_history_id"]
            isOneToOne: false
            referencedRelation: "oral_histories"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "timeline_events_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_events_source_type_code_fkey"
            columns: ["source_type_code"]
            isOneToOne: false
            referencedRelation: "source_types"
            referencedColumns: ["code"]
          },
        ]
      }
      union_partners: {
        Row: {
          family_id: string
          person_id: string
          union_id: string
        }
        ComputedFields: never
        Insert: {
          family_id: string
          person_id: string
          union_id: string
        }
        Update: {
          family_id?: string
          person_id?: string
          union_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "union_partners_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "union_partners_family_id_person_id_fkey"
            columns: ["family_id", "person_id"]
            isOneToOne: false
            referencedRelation: "persons"
            referencedColumns: ["family_id", "id"]
          },
          {
            foreignKeyName: "union_partners_family_id_union_id_fkey"
            columns: ["family_id", "union_id"]
            isOneToOne: false
            referencedRelation: "unions"
            referencedColumns: ["family_id", "id"]
          },
        ]
      }
      union_statuses: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      union_types: {
        Row: {
          code: string
          is_active: boolean
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          is_active?: boolean
          label: string
          sort_order?: number
        }
        Update: {
          code?: string
          is_active?: boolean
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      unions: {
        Row: {
          certainty_code: string
          created_at: string
          end_year: number | null
          family_id: string
          id: string
          import_uid: string | null
          location: string
          notes: string
          start_year: number | null
          status_code: string
          union_order: number
          union_type_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          certainty_code?: string
          created_at?: string
          end_year?: number | null
          family_id: string
          id?: string
          import_uid?: string | null
          location?: string
          notes?: string
          start_year?: number | null
          status_code?: string
          union_order?: number
          union_type_code?: string | null
          updated_at?: string
        }
        Update: {
          certainty_code?: string
          created_at?: string
          end_year?: number | null
          family_id?: string
          id?: string
          import_uid?: string | null
          location?: string
          notes?: string
          start_year?: number | null
          status_code?: string
          union_order?: number
          union_type_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unions_certainty_code_fkey"
            columns: ["certainty_code"]
            isOneToOne: false
            referencedRelation: "certainty_levels"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "unions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unions_status_code_fkey"
            columns: ["status_code"]
            isOneToOne: false
            referencedRelation: "union_statuses"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "unions_union_type_code_fkey"
            columns: ["union_type_code"]
            isOneToOne: false
            referencedRelation: "union_types"
            referencedColumns: ["code"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_family_invite: {
        Args: { invite_token: string }
        Returns: {
          family_id: string
          role: string
        }[]
      }
      accessible_family_ids: {
        Args: { minimum_role?: string }
        Returns: string[]
      }
      begin_family_deletion: {
        Args: { p_family_id: string; p_name: string; p_user_id: string }
        Returns: undefined
      }
      bridge_cultural_group: {
        Args: { ethnic_group: string }
        Returns: Record<string, unknown>
      }
      can_view_family_profile: {
        Args: { target_user_id: string }
        Returns: boolean
      }
      create_family_space:
        | {
            Args: {
              p_birth_date?: string
              p_description: string
              p_home_village?: string
              p_motto: string
              p_self_name: string
              p_surname: string
            }
            Returns: string
          }
        | {
            Args: {
              p_birth_day?: number
              p_birth_month?: number
              p_birth_place?: string
              p_birth_precision?: string
              p_birth_year?: number
              p_country_code?: string
              p_create_self: boolean
              p_description?: string
              p_motto?: string
              p_self_details?: Json
              p_self_name: string
              p_surname: string
            }
            Returns: string
          }
        | {
            Args: {
              p_birth_date?: string
              p_birth_day?: number
              p_birth_month?: number
              p_birth_place?: string
              p_birth_precision?: string
              p_birth_year?: number
              p_country_code?: string
              p_description?: string
              p_motto?: string
              p_self_name: string
              p_surname: string
            }
            Returns: string
          }
      create_gathering_album: {
        Args: { p_family_id: string; p_gathering_id: string }
        Returns: string
      }
      create_union: {
        Args: {
          p_certainty?: string
          p_family_id: string
          p_first_person_id: string
          p_notes?: string
          p_second_person_id: string
          p_status?: string
          p_union_type?: string
        }
        Returns: string
      }
      delete_user_account: { Args: { p_user_id: string }; Returns: undefined }
      ensure_own_profile: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      finish_family_deletion: {
        Args: { p_family_id: string; p_name: string; p_user_id: string }
        Returns: undefined
      }
      give_family_ownership: {
        Args: { p_family_id: string; p_member_id: string }
        Returns: undefined
      }
      has_family_access: {
        Args: { minimum_role?: string; target_family_id: string }
        Returns: boolean
      }
      heritage_date_precision: {
        Args: { chosen: string; d: number; m: number; y: number }
        Returns: string
      }
      heritage_file_accepts_write: { Args: { path: string }; Returns: boolean }
      heritage_file_in_use: { Args: { path: string }; Returns: boolean }
      import_family_tree: {
        Args: {
          p_family_id: string
          p_persons: Json
          p_relationships: Json
          p_replace_existing?: boolean
        }
        Returns: Json
      }
      is_person_minor: { Args: { p_person_id: string }; Returns: boolean }
      merge_duplicate_person: {
        Args: {
          p_family_id: string
          p_keep_person_id: string
          p_merged_fields?: Json
          p_remove_person_id: string
        }
        Returns: string
      }
      prepare_account_deletion: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      save_audio_memory: {
        Args: {
          p_album_id?: string
          p_caption?: string
          p_family_id: string
          p_person_id?: string
          p_recording_date?: string
          p_storage_path: string
          p_title: string
        }
        Returns: string
      }
      save_clan: {
        Args: {
          p_clan: Json
          p_clan_id?: string
          p_family_id: string
          p_surname_variants?: string[]
        }
        Returns: string
      }
      save_memory: {
        Args: {
          p_album_id?: string
          p_caption?: string
          p_date_precision?: string
          p_event_date?: string
          p_event_day?: number
          p_event_month?: number
          p_event_year?: number
          p_family_id: string
          p_file_size_bytes: number
          p_history?: Json
          p_media_type: string
          p_mime_type: string
          p_person_id?: string
          p_person_ids?: string[]
          p_storage_path: string
          p_storyteller_person_id?: string
          p_thumb_storage_path?: string
          p_title: string
        }
        Returns: string
      }
      save_person: {
        Args: {
          p_clan_affiliation_type?: string
          p_clan_name?: string
          p_clans?: Json
          p_cultural_label?: string
          p_cultural_language?: string
          p_cultures?: Json
          p_family_id: string
          p_person: Json
          p_person_id?: string
        }
        Returns: string
      }
      save_praise: {
        Args: {
          p_family_id: string
          p_praise: Json
          p_praise_id?: string
          p_recitation?: Json
        }
        Returns: string
      }
      save_timeline_event: {
        Args: {
          p_date_precision?: string
          p_description?: string
          p_event_date?: string
          p_event_day?: number
          p_event_month?: number
          p_event_type: string
          p_event_year?: number
          p_family_id: string
          p_location?: string
          p_person_id?: string
          p_person_ids?: string[]
          p_title: string
        }
        Returns: string
      }
      save_union: {
        Args: {
          p_certainty?: string
          p_end_year?: number
          p_family_id: string
          p_first_person_id: string
          p_notes?: string
          p_second_person_id: string
          p_start_year?: number
          p_status?: string
          p_union_id?: string
          p_union_type?: string
        }
        Returns: string
      }
      set_all_person_affiliations: {
        Args: {
          p_clans: Json
          p_cultures: Json
          p_family_id: string
          p_person_id: string
        }
        Returns: undefined
      }
      set_my_family_person: {
        Args: { p_family_id: string; p_person_id: string }
        Returns: undefined
      }
      set_person_affiliations: {
        Args: {
          p_clan_affiliation_type: string
          p_clan_name: string
          p_cultural_label: string
          p_cultural_language: string
          p_family_id: string
          p_person_id: string
        }
        Returns: undefined
      }
      storage_path_family_id: { Args: { path: string }; Returns: string }
      storage_path_profile_id: { Args: { path: string }; Returns: string }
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
