export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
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
      announcements: {
        Row: {
          expires_at: string | null
          body: string
          category: string
          created_at: string
          id: string
          published_by: string | null
          starts_at: string
          title: string
        }
        Insert: {
          expires_at?: string | null
          body: string
          category?: string
          created_at?: string
          id?: string
          published_by?: string | null
          starts_at?: string
          title: string
        }
        Update: {
          expires_at?: string | null
          body?: string
          category?: string
          created_at?: string
          id?: string
          published_by?: string | null
          starts_at?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: 'announcements_published_by_fkey'
            columns: ['published_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      appraisal_cycles: {
        Row: {
          created_at: string
          cycle_type: string | null
          id: string
          name: string
          period_end: string
          period_start: string
          status: string
        }
        Insert: {
          created_at?: string
          cycle_type?: string | null
          id?: string
          name: string
          period_end: string
          period_start: string
          status?: string
        }
        Update: {
          created_at?: string
          cycle_type?: string | null
          id?: string
          name?: string
          period_end?: string
          period_start?: string
          status?: string
        }
        Relationships: []
      }
      appraisal_history: {
        Row: {
          appraisal_id: string
          changed_by: string | null
          created_at: string
          field: string
          id: string
          new_value: string | null
          old_value: string | null
        }
        Insert: {
          appraisal_id: string
          changed_by?: string | null
          created_at?: string
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
        }
        Update: {
          appraisal_id?: string
          changed_by?: string | null
          created_at?: string
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'appraisal_history_appraisal_id_fkey'
            columns: ['appraisal_id']
            isOneToOne: false
            referencedRelation: 'appraisals'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appraisal_history_changed_by_fkey'
            columns: ['changed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      appraisal_types: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      appraisals: {
        Row: {
          attendance_score: number
          created_at: string
          created_by: string | null
          cycle_id: string
          employee_feedback: string | null
          hr_feedback: string | null
          id: string
          increment_recommendation: number
          kpi: string | null
          kra: string | null
          manager_feedback: string | null
          overall_score: number
          performance_rating: number | null
          planning_score: number
          promotion_recommended: boolean
          task_score: number
          updated_at: string
          user_id: string
        }
        Insert: {
          attendance_score?: number
          created_at?: string
          created_by?: string | null
          cycle_id: string
          employee_feedback?: string | null
          hr_feedback?: string | null
          id?: string
          increment_recommendation?: number
          kpi?: string | null
          kra?: string | null
          manager_feedback?: string | null
          overall_score?: number
          performance_rating?: number | null
          planning_score?: number
          promotion_recommended?: boolean
          task_score?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          attendance_score?: number
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          employee_feedback?: string | null
          hr_feedback?: string | null
          id?: string
          increment_recommendation?: number
          kpi?: string | null
          kra?: string | null
          manager_feedback?: string | null
          overall_score?: number
          performance_rating?: number | null
          planning_score?: number
          promotion_recommended?: boolean
          task_score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'appraisals_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appraisals_cycle_id_fkey'
            columns: ['cycle_id']
            isOneToOne: false
            referencedRelation: 'appraisal_cycles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'appraisals_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      asset_assignments: {
        Row: {
          asset_id: string
          assigned_at: string
          assignee_id: string
          created_at: string
          id: string
          note: string | null
          returned_at: string | null
        }
        Insert: {
          asset_id: string
          assigned_at?: string
          assignee_id: string
          created_at?: string
          id?: string
          note?: string | null
          returned_at?: string | null
        }
        Update: {
          asset_id?: string
          assigned_at?: string
          assignee_id?: string
          created_at?: string
          id?: string
          note?: string | null
          returned_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'asset_assignments_asset_id_fkey'
            columns: ['asset_id']
            isOneToOne: false
            referencedRelation: 'assets'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'asset_assignments_assignee_id_fkey'
            columns: ['assignee_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      assets: {
        Row: {
          asset_type: string
          batch_no: string | null
          condition: string
          created_at: string
          id: string
          name: string
          serial: string | null
          status: string
        }
        Insert: {
          asset_type: string
          batch_no?: string | null
          condition?: string
          created_at?: string
          id?: string
          name: string
          serial?: string | null
          status?: string
        }
        Update: {
          asset_type?: string
          batch_no?: string | null
          condition?: string
          created_at?: string
          id?: string
          name?: string
          serial?: string | null
          status?: string
        }
        Relationships: []
      }
      attendance_config: {
        Row: {
          minimum_planning_hours: number
          full_day_hours: number
          grace_minutes: number
          half_day_hours: number
          id: boolean
          ip_allowlist: string[]
          office_lat: number
          office_lng: number
          overtime_after_hours: number
          quarter_day_hours: number
          radius_meters: number
          timezone: string
          updated_at: string
          work_end: string
          work_start: string
          break_minutes: number
          location_accuracy_cap_m: number
          count_within_work_hours: boolean
          exclude_lunch: boolean
          lunch_start: string | null
          lunch_end: string | null
        }
        Insert: {
          minimum_planning_hours?: number
          full_day_hours?: number
          grace_minutes?: number
          half_day_hours?: number
          id?: boolean
          ip_allowlist?: string[]
          office_lat?: number
          office_lng?: number
          overtime_after_hours?: number
          quarter_day_hours?: number
          radius_meters?: number
          timezone?: string
          updated_at?: string
          work_end?: string
          work_start?: string
          break_minutes?: number
          location_accuracy_cap_m?: number
          count_within_work_hours?: boolean
          exclude_lunch?: boolean
          lunch_start?: string | null
          lunch_end?: string | null
        }
        Update: {
          minimum_planning_hours?: number
          full_day_hours?: number
          grace_minutes?: number
          half_day_hours?: number
          id?: boolean
          ip_allowlist?: string[]
          office_lat?: number
          office_lng?: number
          overtime_after_hours?: number
          quarter_day_hours?: number
          radius_meters?: number
          timezone?: string
          updated_at?: string
          work_end?: string
          work_start?: string
          break_minutes?: number
          location_accuracy_cap_m?: number
          count_within_work_hours?: boolean
          exclude_lunch?: boolean
          lunch_start?: string | null
          lunch_end?: string | null
        }
        Relationships: []
      }
      attendance_corrections: {
        Row: {
          action: string
          corrected_by: string | null
          created_at: string
          id: string
          new_value: Json | null
          old_value: Json | null
          remarks: string
          user_id: string
          work_date: string
        }
        Insert: {
          action: string
          corrected_by?: string | null
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          remarks: string
          user_id: string
          work_date: string
        }
        Update: {
          action?: string
          corrected_by?: string | null
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          remarks?: string
          user_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: 'attendance_corrections_corrected_by_fkey'
            columns: ['corrected_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'attendance_corrections_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      attendance_days: {
        Row: {
          first_in_at: string | null
          id: string
          is_late: boolean
          last_out_at: string | null
          overtime_minutes: number
          punch_count: number
          status: string
          updated_at: string
          user_id: string
          work_date: string
          worked_minutes: number
          late_minutes: number
          credited_minutes: number
          missed_punch_out: boolean
          is_manual: boolean
          remarks: string | null
          corrected_by: string | null
          corrected_at: string | null
        }
        Insert: {
          first_in_at?: string | null
          id?: string
          is_late?: boolean
          last_out_at?: string | null
          overtime_minutes?: number
          punch_count?: number
          status?: string
          updated_at?: string
          user_id: string
          work_date: string
          worked_minutes?: number
          late_minutes?: number
          credited_minutes?: number
          missed_punch_out?: boolean
          is_manual?: boolean
          remarks?: string | null
          corrected_by?: string | null
          corrected_at?: string | null
        }
        Update: {
          first_in_at?: string | null
          id?: string
          is_late?: boolean
          last_out_at?: string | null
          overtime_minutes?: number
          punch_count?: number
          status?: string
          updated_at?: string
          user_id?: string
          work_date?: string
          worked_minutes?: number
          late_minutes?: number
          credited_minutes?: number
          missed_punch_out?: boolean
          is_manual?: boolean
          remarks?: string | null
          corrected_by?: string | null
          corrected_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'attendance_days_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      attendance_locations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          latitude: number
          longitude: number
          name: string
          notes: string | null
          radius_meters: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          latitude: number
          longitude: number
          name: string
          notes?: string | null
          radius_meters?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          latitude?: number
          longitude?: number
          name?: string
          notes?: string | null
          radius_meters?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_locations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_punches: {
        Row: {
          created_at: string
          distance_meters: number | null
          id: string
          ip_address: string | null
          latitude: number | null
          longitude: number | null
          punch_type: string
          punched_at: string
          selfie_path: string | null
          user_id: string
          within_radius: boolean
          work_date: string
          accuracy_meters: number | null
          location_id: string | null
          location_name: string | null
        }
        Insert: {
          created_at?: string
          distance_meters?: number | null
          id?: string
          ip_address?: string | null
          latitude?: number | null
          longitude?: number | null
          punch_type: string
          punched_at?: string
          selfie_path?: string | null
          user_id: string
          within_radius?: boolean
          work_date: string
          accuracy_meters?: number | null
          location_id?: string | null
          location_name?: string | null
        }
        Update: {
          created_at?: string
          distance_meters?: number | null
          id?: string
          ip_address?: string | null
          latitude?: number | null
          longitude?: number | null
          punch_type?: string
          punched_at?: string
          selfie_path?: string | null
          user_id?: string
          within_radius?: boolean
          work_date?: string
          accuracy_meters?: number | null
          location_id?: string | null
          location_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'attendance_punches_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      candidate_checklist_items: {
        Row: {
          candidate_id: string
          id: string
          item_key: string
          label: string
          note: string | null
          status: string
          updated_at: string
        }
        Insert: {
          candidate_id: string
          id?: string
          item_key: string
          label: string
          note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          candidate_id?: string
          id?: string
          item_key?: string
          label?: string
          note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'candidate_checklist_items_candidate_id_fkey'
            columns: ['candidate_id']
            isOneToOne: false
            referencedRelation: 'candidates'
            referencedColumns: ['id']
          },
        ]
      }
      candidate_documents: {
        Row: {
          candidate_id: string
          created_at: string
          id: string
          storage_path: string
          title: string
          uploaded_by: string | null
        }
        Insert: {
          candidate_id: string
          created_at?: string
          id?: string
          storage_path: string
          title: string
          uploaded_by?: string | null
        }
        Update: {
          candidate_id?: string
          created_at?: string
          id?: string
          storage_path?: string
          title?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'candidate_documents_candidate_id_fkey'
            columns: ['candidate_id']
            isOneToOne: false
            referencedRelation: 'candidates'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'candidate_documents_uploaded_by_fkey'
            columns: ['uploaded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      candidates: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          offer_status: string
          opening_id: string
          phone: string | null
          resume_path: string | null
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id?: string
          offer_status?: string
          opening_id: string
          phone?: string | null
          resume_path?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          offer_status?: string
          opening_id?: string
          phone?: string | null
          resume_path?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'candidates_opening_id_fkey'
            columns: ['opening_id']
            isOneToOne: false
            referencedRelation: 'job_openings'
            referencedColumns: ['id']
          },
        ]
      }
      companies: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      dashboard_preferences: {
        Row: {
          created_at: string
          hidden_items: string[]
          item_order: string[]
          updated_at: string
          user_id: string
          view_mode: string
        }
        Insert: {
          created_at?: string
          hidden_items?: string[]
          item_order?: string[]
          updated_at?: string
          user_id: string
          view_mode: string
        }
        Update: {
          created_at?: string
          hidden_items?: string[]
          item_order?: string[]
          updated_at?: string
          user_id?: string
          view_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: 'dashboard_preferences_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      employee_sidebar_policy: {
        Row: {
          item_key: string
          is_visible: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          item_key: string
          is_visible?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          item_key?: string
          is_visible?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      employee_dashboard_policy: {
        Row: {
          widget_id: string
          is_visible: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          widget_id: string
          is_visible?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          widget_id?: string
          is_visible?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      designations: {
        Row: {
          id: string
          department_id: string
          name: string
          is_active: boolean
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          department_id: string
          name: string
          is_active?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          department_id?: string
          name?: string
          is_active?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      performance_items: {
        Row: {
          id: string
          kind: string
          name: string
          description: string | null
          system_metric: string | null
          is_active: boolean
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          kind: string
          name: string
          description?: string | null
          system_metric?: string | null
          is_active?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          kind?: string
          name?: string
          description?: string | null
          system_metric?: string | null
          is_active?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      designation_performance_items: {
        Row: {
          designation_id: string
          item_id: string
        }
        Insert: {
          designation_id: string
          item_id: string
        }
        Update: {
          designation_id?: string
          item_id?: string
        }
        Relationships: []
      }
      user_performance_items: {
        Row: {
          user_id: string
          item_id: string
          created_at: string
        }
        Insert: {
          user_id: string
          item_id: string
          created_at?: string
        }
        Update: {
          user_id?: string
          item_id?: string
          created_at?: string
        }
        Relationships: []
      }
      appraisal_item_scores: {
        Row: {
          id: string
          appraisal_id: string
          item_id: string | null
          kind: string
          item_name: string
          sort_order: number
          system_metric: string | null
          system_score: number | null
          system_remarks: string | null
          employee_score: number | null
          employee_remarks: string | null
          manager_score: number | null
          manager_remarks: string | null
          hr_score: number | null
          hr_remarks: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          appraisal_id: string
          item_id?: string | null
          kind: string
          item_name: string
          sort_order?: number
          system_metric?: string | null
          system_score?: number | null
          system_remarks?: string | null
          employee_score?: number | null
          employee_remarks?: string | null
          manager_score?: number | null
          manager_remarks?: string | null
          hr_score?: number | null
          hr_remarks?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          appraisal_id?: string
          item_id?: string | null
          kind?: string
          item_name?: string
          sort_order?: number
          system_metric?: string | null
          system_score?: number | null
          system_remarks?: string | null
          employee_score?: number | null
          employee_remarks?: string | null
          manager_score?: number | null
          manager_remarks?: string | null
          hr_score?: number | null
          hr_remarks?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'departments_company_id_fkey'
            columns: ['company_id']
            isOneToOne: false
            referencedRelation: 'companies'
            referencedColumns: ['id']
          },
        ]
      }
      document_file_activity: {
        Row: {
          action: string
          actor_id: string | null
          doc_type: string
          document_id: string | null
          employee_id: string
          file_title: string
          id: string
          occurred_at: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          doc_type: string
          document_id?: string | null
          employee_id: string
          file_title: string
          id?: string
          occurred_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          doc_type?: string
          document_id?: string | null
          employee_id?: string
          file_title?: string
          id?: string
          occurred_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'document_file_activity_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'document_file_activity_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      document_types: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      employee_documents: {
        Row: {
          created_at: string
          doc_type: string
          employee_id: string
          id: string
          storage_path: string
          title: string
          uploaded_by: string | null
          version: number
        }
        Insert: {
          created_at?: string
          doc_type: string
          employee_id: string
          id?: string
          storage_path: string
          title: string
          uploaded_by?: string | null
          version?: number
        }
        Update: {
          created_at?: string
          doc_type?: string
          employee_id?: string
          id?: string
          storage_path?: string
          title?: string
          uploaded_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: 'employee_documents_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'employee_documents_uploaded_by_fkey'
            columns: ['uploaded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      exit_clearances: {
        Row: {
          clearance_type: string
          cleared_at: string | null
          cleared_by: string | null
          id: string
          resignation_id: string
          status: string
        }
        Insert: {
          clearance_type: string
          cleared_at?: string | null
          cleared_by?: string | null
          id?: string
          resignation_id: string
          status?: string
        }
        Update: {
          clearance_type?: string
          cleared_at?: string | null
          cleared_by?: string | null
          id?: string
          resignation_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: 'exit_clearances_cleared_by_fkey'
            columns: ['cleared_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'exit_clearances_resignation_id_fkey'
            columns: ['resignation_id']
            isOneToOne: false
            referencedRelation: 'resignations'
            referencedColumns: ['id']
          },
        ]
      }
      fnf_settlements: {
        Row: {
          breakdown: Json | null
          computed_at: string
          computed_by: string | null
          dues: number
          final_salary: number
          id: string
          last_working_date: string
          leave_encashment: number
          net_payable: number
          user_id: string
        }
        Insert: {
          breakdown?: Json | null
          computed_at?: string
          computed_by?: string | null
          dues?: number
          final_salary?: number
          id?: string
          last_working_date: string
          leave_encashment?: number
          net_payable?: number
          user_id: string
        }
        Update: {
          breakdown?: Json | null
          computed_at?: string
          computed_by?: string | null
          dues?: number
          final_salary?: number
          id?: string
          last_working_date?: string
          leave_encashment?: number
          net_payable?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'fnf_settlements_computed_by_fkey'
            columns: ['computed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'fnf_settlements_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      helpdesk_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      holidays: {
        Row: {
          created_at: string
          holiday_date: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          holiday_date: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          holiday_date?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      interviews: {
        Row: {
          candidate_id: string
          created_at: string
          feedback: string | null
          id: string
          interviewer_id: string | null
          interview_round: string | null
          mode: string
          rating: number | null
          recommendation: string | null
          scheduled_at: string
        }
        Insert: {
          candidate_id: string
          created_at?: string
          feedback?: string | null
          id?: string
          interviewer_id?: string | null
          interview_round?: string | null
          mode?: string
          rating?: number | null
          recommendation?: string | null
          scheduled_at: string
        }
        Update: {
          candidate_id?: string
          created_at?: string
          feedback?: string | null
          id?: string
          interviewer_id?: string | null
          interview_round?: string | null
          mode?: string
          rating?: number | null
          recommendation?: string | null
          scheduled_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'interviews_candidate_id_fkey'
            columns: ['candidate_id']
            isOneToOne: false
            referencedRelation: 'candidates'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'interviews_interviewer_id_fkey'
            columns: ['interviewer_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      job_openings: {
        Row: {
          created_at: string
          department_id: string | null
          description: string | null
          designation: string
          id: string
          status: string
          title: string
        }
        Insert: {
          created_at?: string
          department_id?: string | null
          description?: string | null
          designation: string
          id?: string
          status?: string
          title: string
        }
        Update: {
          created_at?: string
          department_id?: string | null
          description?: string | null
          designation?: string
          id?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: 'job_openings_department_id_fkey'
            columns: ['department_id']
            isOneToOne: false
            referencedRelation: 'departments'
            referencedColumns: ['id']
          },
        ]
      }
      leave_balances: {
        Row: {
          allocated: number
          id: string
          leave_type_id: string
          updated_at: string
          used: number
          user_id: string
          year: number
        }
        Insert: {
          allocated?: number
          id?: string
          leave_type_id: string
          updated_at?: string
          used?: number
          user_id: string
          year: number
        }
        Update: {
          allocated?: number
          id?: string
          leave_type_id?: string
          updated_at?: string
          used?: number
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: 'leave_balances_leave_type_id_fkey'
            columns: ['leave_type_id']
            isOneToOne: false
            referencedRelation: 'leave_types'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'leave_balances_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      leave_requests: {
        Row: {
          admin_remarks: string | null
          created_at: string
          days: number
          decided_at: string | null
          decided_by: string | null
          decision_remarks: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          duration: string
          end_date: string
          id: string
          leave_type_id: string
          reason: string | null
          start_date: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_remarks?: string | null
          created_at?: string
          days?: number
          decided_at?: string | null
          decided_by?: string | null
          decision_remarks?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          duration?: string
          end_date: string
          id?: string
          leave_type_id: string
          reason?: string | null
          start_date: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_remarks?: string | null
          created_at?: string
          days?: number
          decided_at?: string | null
          decided_by?: string | null
          decision_remarks?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          duration?: string
          end_date?: string
          id?: string
          leave_type_id?: string
          reason?: string | null
          start_date?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'leave_requests_deleted_by_fkey'
            columns: ['deleted_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'leave_requests_decided_by_fkey'
            columns: ['decided_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'leave_requests_leave_type_id_fkey'
            columns: ['leave_type_id']
            isOneToOne: false
            referencedRelation: 'leave_types'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'leave_requests_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      leave_types: {
        Row: {
          created_at: string
          default_annual_quota: number
          id: string
          is_paid: boolean
          is_system: boolean
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          default_annual_quota?: number
          id?: string
          is_paid?: boolean
          is_system?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          default_annual_quota?: number
          id?: string
          is_paid?: boolean
          is_system?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      lifecycle_events: {
        Row: {
          created_at: string
          created_by: string | null
          employee_id: string
          event_date: string
          event_type: string
          id: string
          note: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_id: string
          event_date: string
          event_type: string
          id?: string
          note?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_id?: string
          event_date?: string
          event_type?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'lifecycle_events_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lifecycle_events_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      notifications: {
        Row: {
          id: string
          user_id: string
          kind: string
          title: string
          body: string | null
          link: string | null
          payload: Record<string, unknown> | null
          read_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          kind: string
          title: string
          body?: string | null
          link?: string | null
          payload?: Record<string, unknown> | null
          read_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          kind?: string
          title?: string
          body?: string | null
          link?: string | null
          payload?: Record<string, unknown> | null
          read_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      master_audit_log: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          id: number
          master_type: string
          new_value: Json | null
          old_value: Json | null
          record_id: string
        }
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          id?: number
          master_type: string
          new_value?: Json | null
          old_value?: Json | null
          record_id: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          id?: number
          master_type?: string
          new_value?: Json | null
          old_value?: Json | null
          record_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'master_audit_log_changed_by_fkey'
            columns: ['changed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      loans_advances: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          note: string | null
          outstanding: number
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          kind: string
          note?: string | null
          outstanding: number
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          outstanding?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'loans_advances_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      meeting_invitees: {
        Row: {
          id: string
          meeting_id: string
          responded_at: string | null
          status: string
          user_id: string
        }
        Insert: {
          id?: string
          meeting_id: string
          responded_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          id?: string
          meeting_id?: string
          responded_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'meeting_invitees_meeting_id_fkey'
            columns: ['meeting_id']
            isOneToOne: false
            referencedRelation: 'meetings'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'meeting_invitees_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      meetings: {
        Row: {
          created_at: string
          description: string | null
          ends_at: string | null
          host_id: string
          id: string
          meeting_link: string | null
          starts_at: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          ends_at?: string | null
          host_id: string
          id?: string
          meeting_link?: string | null
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          ends_at?: string | null
          host_id?: string
          id?: string
          meeting_link?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'meetings_host_id_fkey'
            columns: ['host_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      monitoring_config: {
        Row: {
          capture_interval_minutes: number
          id: boolean
          updated_at: string
        }
        Insert: {
          capture_interval_minutes?: number
          id?: boolean
          updated_at?: string
        }
        Update: {
          capture_interval_minutes?: number
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      onboarding: {
        Row: {
          employee_id: string
          id: string
          started_at: string
          status: string
          updated_at: string
        }
        Insert: {
          employee_id: string
          id?: string
          started_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          employee_id?: string
          id?: string
          started_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'onboarding_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      onboarding_items: {
        Row: {
          document_path: string | null
          id: string
          item_key: string
          label: string
          onboarding_id: string
          status: string
          updated_at: string
        }
        Insert: {
          document_path?: string | null
          id?: string
          item_key: string
          label: string
          onboarding_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          document_path?: string | null
          id?: string
          item_key?: string
          label?: string
          onboarding_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'onboarding_items_onboarding_id_fkey'
            columns: ['onboarding_id']
            isOneToOne: false
            referencedRelation: 'onboarding'
            referencedColumns: ['id']
          },
        ]
      }
      onboarding_templates: {
        Row: {
          body: string
          created_at: string
          designation: string | null
          doc_type: string
          id: string
          title: string
        }
        Insert: {
          body: string
          created_at?: string
          designation?: string | null
          doc_type: string
          id?: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          designation?: string | null
          doc_type?: string
          id?: string
          title?: string
        }
        Relationships: []
      }
      payslip_templates: {
        Row: {
          body_template: string
          created_at: string
          footer: string | null
          id: string
          is_default: boolean
          letterhead: string | null
          logo_url: string | null
          name: string
          updated_at: string
        }
        Insert: {
          body_template?: string
          created_at?: string
          footer?: string | null
          id?: string
          is_default?: boolean
          letterhead?: string | null
          logo_url?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          body_template?: string
          created_at?: string
          footer?: string | null
          id?: string
          is_default?: boolean
          letterhead?: string | null
          logo_url?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      permissions: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          key: string
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          key: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          key?: string
        }
        Relationships: []
      }
      planning_compliance: {
        Row: {
          created_at: string
          id: string
          unlock_remarks: string | null
          unlocked: boolean
          unlocked_at: string | null
          unlocked_by: string | null
          updated_at: string
          user_id: string
          work_date: string
        }
        Insert: {
          created_at?: string
          id?: string
          unlock_remarks?: string | null
          unlocked?: boolean
          unlocked_at?: string | null
          unlocked_by?: string | null
          updated_at?: string
          user_id: string
          work_date: string
        }
        Update: {
          created_at?: string
          id?: string
          unlock_remarks?: string | null
          unlocked?: boolean
          unlocked_at?: string | null
          unlocked_by?: string | null
          updated_at?: string
          user_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: 'planning_compliance_unlocked_by_fkey'
            columns: ['unlocked_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'planning_compliance_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      planning_config: {
        Row: {
          day_end: string
          day_start: string
          id: boolean
          policy: string
          slot_interval_hours: number
          updated_at: string
          late_entry_grace_minutes: number
        }
        Insert: {
          day_end?: string
          day_start?: string
          id?: boolean
          policy?: string
          slot_interval_hours?: number
          updated_at?: string
          late_entry_grace_minutes?: number
        }
        Update: {
          day_end?: string
          day_start?: string
          id?: boolean
          policy?: string
          slot_interval_hours?: number
          updated_at?: string
          late_entry_grace_minutes?: number
        }
        Relationships: []
      }
      planning_unlock_history: {
        Row: {
          created_at: string
          id: string
          remarks: string
          unlocked_by: string | null
          user_id: string
          work_date: string
        }
        Insert: {
          created_at?: string
          id?: string
          remarks: string
          unlocked_by?: string | null
          user_id: string
          work_date: string
        }
        Update: {
          created_at?: string
          id?: string
          remarks?: string
          unlocked_by?: string | null
          user_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: 'planning_unlock_history_unlocked_by_fkey'
            columns: ['unlocked_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'planning_unlock_history_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      planning_history: {
        Row: {
          after_data: Json | null
          before_data: Json | null
          changed_by: string | null
          created_at: string
          id: string
          slot_id: string
        }
        Insert: {
          after_data?: Json | null
          before_data?: Json | null
          changed_by?: string | null
          created_at?: string
          id?: string
          slot_id: string
        }
        Update: {
          after_data?: Json | null
          before_data?: Json | null
          changed_by?: string | null
          created_at?: string
          id?: string
          slot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'planning_history_changed_by_fkey'
            columns: ['changed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'planning_history_slot_id_fkey'
            columns: ['slot_id']
            isOneToOne: false
            referencedRelation: 'planning_slots'
            referencedColumns: ['id']
          },
        ]
      }
      planning_slots: {
        Row: {
          challenges: string | null
          created_at: string
          end_time: string | null
          id: string
          kind: string
          plan_date: string
          progress: number
          remarks: string | null
          slot_index: number
          slot_label: string
          start_time: string | null
          task_id: string | null
          task_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          challenges?: string | null
          created_at?: string
          end_time?: string | null
          id?: string
          kind?: string
          plan_date: string
          progress?: number
          remarks?: string | null
          slot_index: number
          slot_label: string
          start_time?: string | null
          task_id?: string | null
          task_name?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          challenges?: string | null
          created_at?: string
          end_time?: string | null
          id?: string
          kind?: string
          plan_date?: string
          progress?: number
          remarks?: string | null
          slot_index?: number
          slot_label?: string
          start_time?: string | null
          task_id?: string | null
          task_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'planning_slots_task_id_fkey'
            columns: ['task_id']
            isOneToOne: false
            referencedRelation: 'tasks'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'planning_slots_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      policy_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      policies: {
        Row: {
          attachments: Json
          category: string
          created_at: string
          current_version: number
          id: string
          is_active: boolean
          title: string
          updated_at: string
        }
        Insert: {
          attachments?: Json
          category: string
          created_at?: string
          current_version?: number
          id?: string
          is_active?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          attachments?: Json
          category?: string
          created_at?: string
          current_version?: number
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      policy_acknowledgements: {
        Row: {
          acknowledged_at: string
          id: string
          policy_version_id: string
          user_id: string
        }
        Insert: {
          acknowledged_at?: string
          id?: string
          policy_version_id: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string
          id?: string
          policy_version_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'policy_acknowledgements_policy_version_id_fkey'
            columns: ['policy_version_id']
            isOneToOne: false
            referencedRelation: 'policy_versions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'policy_acknowledgements_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      policy_versions: {
        Row: {
          change_note: string | null
          content: string
          created_at: string
          created_by: string | null
          id: string
          policy_id: string
          version: number
        }
        Insert: {
          change_note?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          policy_id: string
          version: number
        }
        Update: {
          change_note?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          policy_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: 'policy_versions_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'policy_versions_policy_id_fkey'
            columns: ['policy_id']
            isOneToOne: false
            referencedRelation: 'policies'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          department_id: string | null
          email: string
          employee_code: string | null
          full_name: string
          id: string
          phone: string | null
          reporting_manager_id: string | null
          status: string
          team_id: string | null
          updated_at: string
          task_capacity: number | null
          kra: string | null
          kpi: string | null
          kra_value: number | null
          kpi_value: number | null
          designation_id: string | null
          attendance_exempt: boolean | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          department_id?: string | null
          email: string
          employee_code?: string | null
          full_name?: string
          id: string
          phone?: string | null
          reporting_manager_id?: string | null
          status?: string
          team_id?: string | null
          updated_at?: string
          task_capacity?: number | null
          kra?: string | null
          kpi?: string | null
          kra_value?: number | null
          kpi_value?: number | null
          designation_id?: string | null
          attendance_exempt?: boolean | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          department_id?: string | null
          email?: string
          employee_code?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          reporting_manager_id?: string | null
          status?: string
          team_id?: string | null
          updated_at?: string
          task_capacity?: number | null
          kra?: string | null
          kpi?: string | null
          kra_value?: number | null
          kpi_value?: number | null
          designation_id?: string | null
          attendance_exempt?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: 'profiles_department_id_fkey'
            columns: ['department_id']
            isOneToOne: false
            referencedRelation: 'departments'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'profiles_reporting_manager_id_fkey'
            columns: ['reporting_manager_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'profiles_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      recognitions: {
        Row: {
          award_type: string
          awarded_by: string | null
          created_at: string
          employee_id: string
          id: string
          note: string | null
          points: number
        }
        Insert: {
          award_type: string
          awarded_by?: string | null
          created_at?: string
          employee_id: string
          id?: string
          note?: string | null
          points?: number
        }
        Update: {
          award_type?: string
          awarded_by?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          note?: string | null
          points?: number
        }
        Relationships: [
          {
            foreignKeyName: 'recognitions_awarded_by_fkey'
            columns: ['awarded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'recognitions_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      resignations: {
        Row: {
          employee_id: string
          exit_interview_notes: string | null
          id: string
          last_working_date: string
          reason: string | null
          status: string
          submitted_at: string
          updated_at: string
        }
        Insert: {
          employee_id: string
          exit_interview_notes?: string | null
          id?: string
          last_working_date: string
          reason?: string | null
          status?: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          employee_id?: string
          exit_interview_notes?: string | null
          id?: string
          last_working_date?: string
          reason?: string | null
          status?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'resignations_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      sidebar_preferences: {
        Row: {
          collapsed: boolean
          created_at: string
          hidden_items: string[]
          item_order: string[]
          updated_at: string
          user_id: string
          view_mode: string
          collapsed_groups: string[]
        }
        Insert: {
          collapsed?: boolean
          created_at?: string
          hidden_items?: string[]
          item_order?: string[]
          updated_at?: string
          user_id: string
          view_mode: string
          collapsed_groups?: string[]
        }
        Update: {
          collapsed?: boolean
          created_at?: string
          hidden_items?: string[]
          item_order?: string[]
          updated_at?: string
          user_id?: string
          view_mode?: string
          collapsed_groups?: string[]
        }
        Relationships: [
          {
            foreignKeyName: 'sidebar_preferences_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      role_field_access: {
        Row: { field_key: string; is_visible: boolean; module: string; role_id: string }
        Insert: { field_key: string; is_visible?: boolean; module: string; role_id: string }
        Update: { field_key?: string; is_visible?: boolean; module?: string; role_id?: string }
        Relationships: []
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_id: string
          role_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          permission_id: string
          role_id: string
        }
        Update: {
          created_at?: string
          id?: string
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'role_permissions_permission_id_fkey'
            columns: ['permission_id']
            isOneToOne: false
            referencedRelation: 'permissions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'role_permissions_role_id_fkey'
            columns: ['role_id']
            isOneToOne: false
            referencedRelation: 'roles'
            referencedColumns: ['id']
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          in_manager_list: boolean | null
          is_system: boolean
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          in_manager_list?: boolean | null
          is_system?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          in_manager_list?: boolean | null
          is_system?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      salary_adjustments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          kind: string
          note: string | null
          period_month: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          note?: string | null
          period_month: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          note?: string | null
          period_month?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'salary_adjustments_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'salary_adjustments_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      salary_policy: {
        Row: {
          esic_percent: number
          half_day_factor: number
          id: boolean
          late_penalty_per_day: number
          overtime_rate_per_hour: number
          paid_leave_paid: boolean
          pf_percent: number
          planning_penalty_per_day: number
          professional_tax: number
          quarter_day_factor: number
          tds_percent: number
          updated_at: string
          working_days_per_month: number
          pay_sundays_holidays: boolean
        }
        Insert: {
          esic_percent?: number
          half_day_factor?: number
          id?: boolean
          late_penalty_per_day?: number
          overtime_rate_per_hour?: number
          paid_leave_paid?: boolean
          pf_percent?: number
          planning_penalty_per_day?: number
          professional_tax?: number
          quarter_day_factor?: number
          tds_percent?: number
          updated_at?: string
          working_days_per_month?: number
          pay_sundays_holidays?: boolean
        }
        Update: {
          esic_percent?: number
          half_day_factor?: number
          id?: boolean
          late_penalty_per_day?: number
          overtime_rate_per_hour?: number
          paid_leave_paid?: boolean
          pf_percent?: number
          planning_penalty_per_day?: number
          professional_tax?: number
          quarter_day_factor?: number
          tds_percent?: number
          updated_at?: string
          working_days_per_month?: number
          pay_sundays_holidays?: boolean
        }
        Relationships: []
      }
      salary_profiles: {
        Row: {
          components: Json
          id: string
          monthly_ctc: number
          updated_at: string
          user_id: string
        }
        Insert: {
          components?: Json
          id?: string
          monthly_ctc?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          components?: Json
          id?: string
          monthly_ctc?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'salary_profiles_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      salary_runs: {
        Row: {
          absent_days: number
          base_earned: number
          breakdown: Json | null
          computed_at: string
          computed_by: string | null
          esic: number
          gross: number
          half_days: number
          id: string
          incentives: number
          increments: number
          late_count: number
          net: number
          overtime_minutes: number
          overtime_pay: number
          paid_leave_days: number
          penalties: number
          period_month: string
          pf: number
          planning_noncompliant_days: number
          present_days: number
          professional_tax: number
          quarter_days: number
          status: string
          tds: number
          user_id: string
        }
        Insert: {
          absent_days?: number
          base_earned?: number
          breakdown?: Json | null
          computed_at?: string
          computed_by?: string | null
          esic?: number
          gross?: number
          half_days?: number
          id?: string
          incentives?: number
          increments?: number
          late_count?: number
          net?: number
          overtime_minutes?: number
          overtime_pay?: number
          paid_leave_days?: number
          penalties?: number
          period_month: string
          pf?: number
          planning_noncompliant_days?: number
          present_days?: number
          professional_tax?: number
          quarter_days?: number
          status?: string
          tds?: number
          user_id: string
        }
        Update: {
          absent_days?: number
          base_earned?: number
          breakdown?: Json | null
          computed_at?: string
          computed_by?: string | null
          esic?: number
          gross?: number
          half_days?: number
          id?: string
          incentives?: number
          increments?: number
          late_count?: number
          net?: number
          overtime_minutes?: number
          overtime_pay?: number
          paid_leave_days?: number
          penalties?: number
          period_month?: string
          pf?: number
          planning_noncompliant_days?: number
          present_days?: number
          professional_tax?: number
          quarter_days?: number
          status?: string
          tds?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'salary_runs_computed_by_fkey'
            columns: ['computed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'salary_runs_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      screenshots: {
        Row: {
          activity_status: string
          captured_at: string
          created_at: string
          id: string
          storage_path: string
          system_name: string | null
          user_id: string
        }
        Insert: {
          activity_status?: string
          captured_at?: string
          created_at?: string
          id?: string
          storage_path: string
          system_name?: string | null
          user_id: string
        }
        Update: {
          activity_status?: string
          captured_at?: string
          created_at?: string
          id?: string
          storage_path?: string
          system_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'screenshots_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      task_remarks: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          task_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          task_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'task_remarks_author_id_fkey'
            columns: ['author_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'task_remarks_task_id_fkey'
            columns: ['task_id']
            isOneToOne: false
            referencedRelation: 'tasks'
            referencedColumns: ['id']
          },
        ]
      }
      task_status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          from_status_id: string | null
          id: string
          remarks: string | null
          task_id: string
          to_status_id: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_status_id?: string | null
          id?: string
          remarks?: string | null
          task_id: string
          to_status_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_status_id?: string | null
          id?: string
          remarks?: string | null
          task_id?: string
          to_status_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'task_status_history_changed_by_fkey'
            columns: ['changed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'task_status_history_from_status_id_fkey'
            columns: ['from_status_id']
            isOneToOne: false
            referencedRelation: 'task_statuses'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'task_status_history_task_id_fkey'
            columns: ['task_id']
            isOneToOne: false
            referencedRelation: 'tasks'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'task_status_history_to_status_id_fkey'
            columns: ['to_status_id']
            isOneToOne: false
            referencedRelation: 'task_statuses'
            referencedColumns: ['id']
          },
        ]
      }
      task_categories: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          nature: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          nature?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          nature?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'task_categories_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      task_template_users: {
        Row: { template_id: string; user_id: string }
        Insert: { template_id: string; user_id: string }
        Update: { template_id?: string; user_id?: string }
        Relationships: [
          {
            foreignKeyName: 'task_template_users_template_id_fkey'
            columns: ['template_id']
            isOneToOne: false
            referencedRelation: 'task_templates'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'task_template_users_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      task_templates: {
        Row: {
          category_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          nature: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          category_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          nature?: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          nature?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'task_templates_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'task_categories'
            referencedColumns: ['id']
          },
        ]
      }
      task_statuses: {
        Row: {
          created_at: string
          id: string
          is_system: boolean
          is_terminal: boolean
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_system?: boolean
          is_terminal?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_system?: boolean
          is_terminal?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      task_policy: {
        Row: {
          default_task_capacity: number
          id: boolean
          updated_at: string
        }
        Insert: {
          default_task_capacity?: number
          id?: boolean
          updated_at?: string
        }
        Update: {
          default_task_capacity?: number
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assignee_id: string | null
          category_id: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          id: string
          priority: string
          remarks: string | null
          status_id: string
          task_type: string
          template_id: string | null
          title: string
          updated_at: string
          completed_at: string | null
          progress_percent: number
          accepted_at: string | null
          rejected_at: string | null
          submitted_at: string | null
          approved_at: string | null
          approved_by: string | null
          rejection_reason: string | null
          rework_reason: string | null
          bulk_key: string | null
        }
        Insert: {
          assignee_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          remarks?: string | null
          status_id: string
          task_type?: string
          template_id?: string | null
          title: string
          updated_at?: string
          completed_at?: string | null
          progress_percent?: number
          accepted_at?: string | null
          rejected_at?: string | null
          submitted_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          rejection_reason?: string | null
          rework_reason?: string | null
          bulk_key?: string | null
        }
        Update: {
          assignee_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          remarks?: string | null
          status_id?: string
          task_type?: string
          template_id?: string | null
          title?: string
          updated_at?: string
          completed_at?: string | null
          progress_percent?: number
          accepted_at?: string | null
          rejected_at?: string | null
          submitted_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          rejection_reason?: string | null
          rework_reason?: string | null
          bulk_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'tasks_assignee_id_fkey'
            columns: ['assignee_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tasks_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'task_categories'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tasks_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tasks_status_id_fkey'
            columns: ['status_id']
            isOneToOne: false
            referencedRelation: 'task_statuses'
            referencedColumns: ['id']
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          department_id: string
          id: string
          name: string
          reporting_manager_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          department_id: string
          id?: string
          name: string
          reporting_manager_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          department_id?: string
          id?: string
          name?: string
          reporting_manager_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'teams_department_id_fkey'
            columns: ['department_id']
            isOneToOne: false
            referencedRelation: 'departments'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'teams_reporting_manager_id_fkey'
            columns: ['reporting_manager_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      ticket_updates: {
        Row: {
          author_id: string | null
          created_at: string
          id: string
          message: string | null
          status: string | null
          ticket_id: string
        }
        Insert: {
          author_id?: string | null
          created_at?: string
          id?: string
          message?: string | null
          status?: string | null
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          created_at?: string
          id?: string
          message?: string | null
          status?: string | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ticket_updates_author_id_fkey'
            columns: ['author_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ticket_updates_ticket_id_fkey'
            columns: ['ticket_id']
            isOneToOne: false
            referencedRelation: 'tickets'
            referencedColumns: ['id']
          },
        ]
      }
      tickets: {
        Row: {
          closed_at: string | null
          assigned_to: string | null
          category: string
          created_at: string
          description: string | null
          escalated: boolean
          id: string
          priority: string
          raised_by: string
          sla_due_at: string | null
          status: string
          subject: string
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          assigned_to?: string | null
          category: string
          created_at?: string
          description?: string | null
          escalated?: boolean
          id?: string
          priority?: string
          raised_by: string
          sla_due_at?: string | null
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          assigned_to?: string | null
          category?: string
          created_at?: string
          description?: string | null
          escalated?: boolean
          id?: string
          priority?: string
          raised_by?: string
          sla_due_at?: string | null
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'tickets_assigned_to_fkey'
            columns: ['assigned_to']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tickets_raised_by_fkey'
            columns: ['raised_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      training_assignments: {
        Row: {
          assessment_result: string | null
          assessment_score: number | null
          certificate_issued: boolean
          acknowledged_at: string | null
          assigned_at: string
          assigned_by: string | null
          completed_at: string | null
          id: string
          module_id: string
          status: string
          user_id: string
        }
        Insert: {
          assessment_result?: string | null
          assessment_score?: number | null
          certificate_issued?: boolean
          acknowledged_at?: string | null
          assigned_at?: string
          assigned_by?: string | null
          completed_at?: string | null
          id?: string
          module_id: string
          status?: string
          user_id: string
        }
        Update: {
          assessment_result?: string | null
          assessment_score?: number | null
          certificate_issued?: boolean
          acknowledged_at?: string | null
          assigned_at?: string
          assigned_by?: string | null
          completed_at?: string | null
          id?: string
          module_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'training_assignments_assigned_by_fkey'
            columns: ['assigned_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'training_assignments_module_id_fkey'
            columns: ['module_id']
            isOneToOne: false
            referencedRelation: 'training_modules'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'training_assignments_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      training_attachments: {
        Row: {
          created_at: string
          id: string
          module_id: string
          storage_path: string
          title: string
        }
        Insert: {
          created_at?: string
          id?: string
          module_id: string
          storage_path: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          module_id?: string
          storage_path?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: 'training_attachments_module_id_fkey'
            columns: ['module_id']
            isOneToOne: false
            referencedRelation: 'training_modules'
            referencedColumns: ['id']
          },
        ]
      }
      training_modules: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'training_modules_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      user_field_access: {
        Row: { field_key: string; is_visible: boolean; module: string; user_id: string }
        Insert: { field_key: string; is_visible?: boolean; module: string; user_id: string }
        Update: { field_key?: string; is_visible?: boolean; module?: string; user_id?: string }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'user_roles_role_id_fkey'
            columns: ['role_id']
            isOneToOne: false
            referencedRelation: 'roles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'user_roles_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      visitors: {
        Row: {
          checked_in_at: string | null
          checked_out_at: string | null
          company: string | null
          created_at: string
          host_id: string | null
          id: string
          name: string
          pass_code: string
          purpose: string | null
          visit_date: string
        }
        Insert: {
          checked_in_at?: string | null
          checked_out_at?: string | null
          company?: string | null
          created_at?: string
          host_id?: string | null
          id?: string
          name: string
          pass_code?: string
          purpose?: string | null
          visit_date: string
        }
        Update: {
          checked_in_at?: string | null
          checked_out_at?: string | null
          company?: string | null
          created_at?: string
          host_id?: string | null
          id?: string
          name?: string
          pass_code?: string
          purpose?: string | null
          visit_date?: string
        }
        Relationships: [
          {
            foreignKeyName: 'visitors_host_id_fkey'
            columns: ['host_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      workflow_definitions: {
        Row: {
          description: string | null
          created_at: string
          entity_type: string
          id: string
          is_active: boolean
          name: string
          owner_id: string | null
        }
        Insert: {
          description?: string | null
          created_at?: string
          entity_type?: string
          id?: string
          is_active?: boolean
          name: string
          owner_id?: string | null
        }
        Update: {
          description?: string | null
          created_at?: string
          entity_type?: string
          id?: string
          is_active?: boolean
          name?: string
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'workflow_definitions_owner_id_fkey'
            columns: ['owner_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      workflow_steps: {
        Row: {
          definition_id: string
          id: string
          name: string
          step_order: number
        }
        Insert: {
          definition_id: string
          id?: string
          name: string
          step_order: number
        }
        Update: {
          definition_id?: string
          id?: string
          name?: string
          step_order?: number
        }
        Relationships: [
          {
            foreignKeyName: 'workflow_steps_definition_id_fkey'
            columns: ['definition_id']
            isOneToOne: false
            referencedRelation: 'workflow_definitions'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acknowledge_policy: { Args: { p_version: string }; Returns: Json }
      add_task_remark: {
        Args: { p_body: string; p_task: string }
        Returns: Json
      }
      assign_asset: {
        Args: { p_asset: string; p_assignee: string }
        Returns: Json
      }
      admin_reset_attendance: {
        Args: { p_date: string; p_remarks: string; p_user: string }
        Returns: Json
      }
      admin_set_attendance: {
        Args: {
          p_date: string
          p_in: string | null
          p_out: string | null
          p_remarks: string
          p_status: string | null
          p_user: string
        }
        Returns: Json
      }
      attendance_punch: {
        Args: {
          p_accuracy?: number
          p_ip?: string
          p_lat: number
          p_lng: number
          p_selfie_path?: string
          p_type: string
        }
        Returns: Json
      }
      attendance_status_for: { Args: { p_minutes: number }; Returns: string }
      clear_exit_item: { Args: { p_clearance: string }; Returns: Json }
      close_stale_attendance: { Args: { p_user?: string }; Returns: number }
      compute_appraisal_scores: { Args: { p_appraisal: string }; Returns: Json }
      decide_leave: {
        Args: { p_decision: string; p_remarks?: string; p_request: string }
        Returns: Json
      }
      log_document_download: { Args: { p_document: string }; Returns: Json }
      delete_leave_request: {
        Args: { p_reason?: string; p_request: string }
        Returns: Json
      }
      directory: {
        Args: never
        Returns: {
          email: string
          full_name: string
          id: string
        }[]
      }
      has_permission: { Args: { perm: string }; Returns: boolean }
      haversine_m: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      health_check: { Args: never; Returns: string }
      is_meeting_host: { Args: { p_meeting: string }; Returns: boolean }
      manager_candidate_ids: { Args: never; Returns: string[] }
      set_task_template_users: { Args: { tid: string; uids: string[] }; Returns: undefined }
      sync_task_template: { Args: { tid: string }; Returns: Json }
      delete_task_template: { Args: { tid: string }; Returns: Json }
      task_template_for_me: { Args: { tid: string }; Returns: boolean }
      is_meeting_invitee: { Args: { p_meeting: string }; Returns: boolean }
      my_permissions: { Args: never; Returns: string[] }
      my_allowed_fields: {
        Args: { p_module: string }
        Returns: { field_key: string; is_visible: boolean }[]
      }
      my_roles: { Args: never; Returns: string[] }
      planning_day_fully_planned: {
        Args: { p_date: string; p_user: string }
        Returns: boolean
      }
      publish_policy_version: {
        Args: { p_change_note?: string; p_content: string; p_policy: string }
        Returns: Json
      }
      punch_in_lock_status: { Args: never; Returns: Json }
      punch_lock_overview: { Args: never; Returns: Json }
      punch_in_locked_for: {
        Args: { p_today: string; p_user: string }
        Returns: Json
      }
      recompute_attendance_day: {
        Args: { p_date: string; p_user: string }
        Returns: undefined
      }
      return_asset: { Args: { p_asset: string }; Returns: Json }
      start_candidate_checklist: {
        Args: { p_candidate: string }
        Returns: Json
      }
      start_exit: {
        Args: {
          p_employee: string
          p_last_working_date: string
          p_reason?: string
        }
        Returns: Json
      }
      start_onboarding: { Args: { p_employee: string }; Returns: Json }
      nearest_attendance_location: {
        Args: { p_lat: number; p_lng: number }
        Returns: {
          location_id: string | null
          name: string
          distance_m: number
          radius_m: number
        }[]
      }
      planning_compliant_days: {
        Args: { p_from: string; p_to: string; p_user: string }
        Returns: string[]
      }
      transfer_asset: {
        Args: { p_asset: string; p_new_assignee: string }
        Returns: Json
      }
      unlock_planning: {
        Args: { p_remarks: string; p_user: string }
        Returns: Json
      }
      accept_task: {
        Args: { p_remarks?: string | null; p_task: string }
        Returns: Json
      }
      approve_task: {
        Args: { p_remarks?: string | null; p_task: string }
        Returns: Json
      }
      effective_task_capacity: { Args: { p_user: string }; Returns: number }
      is_task_approver_for: { Args: { p_task: string; p_user: string }; Returns: boolean }
      open_task_count: { Args: { p_user: string }; Returns: number }
      reject_task: {
        Args: { p_reason: string; p_task: string }
        Returns: Json
      }
      rework_task: {
        Args: { p_reason: string; p_task: string }
        Returns: Json
      }
      start_task: { Args: { p_task: string }; Returns: Json }
      submit_task: {
        Args: { p_remarks?: string | null; p_task: string }
        Returns: Json
      }
      update_task_progress: {
        Args: { p_percent: number; p_task: string }
        Returns: Json
      }
      update_employee_appraisal_feedback: {
        Args: { p_appraisal: string; p_feedback: string }
        Returns: Json
      }
      update_task_status: {
        Args: { p_remarks?: string; p_status: string; p_task: string }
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
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
