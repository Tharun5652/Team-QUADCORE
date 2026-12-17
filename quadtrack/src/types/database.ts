// Generated from the live Supabase schema. Regenerate with: npx supabase gen types typescript --project-id lxfhhfpekvleqooqcwca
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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity: string
          entity_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity: string
          entity_id?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      custody_handovers: {
        Row: {
          condition: Database["public"]["Enums"]["package_condition"]
          created_at: string
          expected_package_count: number
          from_label: string
          from_user_id: string | null
          hub_id: string | null
          id: string
          integrity_ok: boolean
          notes: string | null
          package_count: number
          place_label: string
          proof_path: string | null
          recorded_by: string
          shipment_id: string
          status_at_handover: Database["public"]["Enums"]["shipment_status"]
          to_label: string
          to_user_id: string | null
          tracking_id: string
        }
        ComputedFields: never
        Insert: {
          condition?: Database["public"]["Enums"]["package_condition"]
          created_at?: string
          expected_package_count: number
          from_label: string
          from_user_id?: string | null
          hub_id?: string | null
          id?: string
          integrity_ok?: boolean
          notes?: string | null
          package_count: number
          place_label: string
          proof_path?: string | null
          recorded_by: string
          shipment_id: string
          status_at_handover: Database["public"]["Enums"]["shipment_status"]
          to_label: string
          to_user_id?: string | null
          tracking_id: string
        }
        Update: {
          condition?: Database["public"]["Enums"]["package_condition"]
          created_at?: string
          expected_package_count?: number
          from_label?: string
          from_user_id?: string | null
          hub_id?: string | null
          id?: string
          integrity_ok?: boolean
          notes?: string | null
          package_count?: number
          place_label?: string
          proof_path?: string | null
          recorded_by?: string
          shipment_id?: string
          status_at_handover?: Database["public"]["Enums"]["shipment_status"]
          to_label?: string
          to_user_id?: string | null
          tracking_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custody_handovers_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custody_handovers_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custody_handovers_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custody_handovers_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custody_handovers_to_user_id_fkey"
            columns: ["to_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_demo: boolean
          phone: string | null
          pin_code: string | null
          state: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          email: string
          full_name?: string
          id: string
          is_demo?: boolean
          phone?: string | null
          pin_code?: string | null
          state?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_demo?: boolean
          phone?: string | null
          pin_code?: string | null
          state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_partners: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_demo: boolean
          phone: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          service_area: string
          service_states: string[]
          status: Database["public"]["Enums"]["verification_status"]
          vehicle_number: string | null
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id: string
          is_demo?: boolean
          phone: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_area: string
          service_states?: string[]
          status?: Database["public"]["Enums"]["verification_status"]
          vehicle_number?: string | null
          vehicle_type: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_demo?: boolean
          phone?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_area?: string
          service_states?: string[]
          status?: Database["public"]["Enums"]["verification_status"]
          vehicle_number?: string | null
          vehicle_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_partners_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_partners_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_proofs: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          partner_id: string
          receiver_name: string
          shipment_id: string
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          partner_id: string
          receiver_name: string
          shipment_id: string
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          partner_id?: string
          receiver_name?: string
          shipment_id?: string
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_proofs_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "delivery_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_proofs_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      hubs: {
        Row: {
          address: string
          city: string
          created_at: string
          hub_code: string
          id: string
          is_active: boolean
          is_demo: boolean
          name: string
          operator_id: string | null
          pin_code: string
          state: string
        }
        ComputedFields: never
        Insert: {
          address: string
          city: string
          created_at?: string
          hub_code: string
          id?: string
          is_active?: boolean
          is_demo?: boolean
          name: string
          operator_id?: string | null
          pin_code: string
          state: string
        }
        Update: {
          address?: string
          city?: string
          created_at?: string
          hub_code?: string
          id?: string
          is_active?: boolean
          is_demo?: boolean
          name?: string
          operator_id?: string | null
          pin_code?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "hubs_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_outbox: {
        Row: {
          attempts: number
          created_at: string
          event_key: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          provider_message_id: string | null
          recipient_email: string
          shipment_id: string | null
          status: string
          template: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_key: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider_message_id?: string | null
          recipient_email: string
          shipment_id?: string | null
          status?: string
          template: string
        }
        Update: {
          attempts?: number
          created_at?: string
          event_key?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider_message_id?: string | null
          recipient_email?: string
          shipment_id?: string | null
          status?: string
          template?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_outbox_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          shipment_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          shipment_id?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          shipment_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: string
          created_at: string
          email: string
          full_name: string
          id: string
          is_demo: boolean
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          created_at?: string
          email: string
          full_name?: string
          id: string
          is_demo?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          account_status?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_demo?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      seller_documents: {
        Row: {
          doc_type: string
          file_name: string
          id: string
          seller_id: string
          storage_path: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          doc_type?: string
          file_name: string
          id?: string
          seller_id: string
          storage_path: string
          uploaded_at?: string
        }
        Update: {
          doc_type?: string
          file_name?: string
          id?: string
          seller_id?: string
          storage_path?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_documents_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      sellers: {
        Row: {
          address: string
          business_name: string
          city: string
          created_at: string
          email: string
          gstin: string | null
          id: string
          is_demo: boolean
          phone: string
          pickup_address: string
          pickup_city: string
          pickup_pin_code: string
          pickup_state: string
          pin_code: string
          registration_number: string | null
          rejection_reason: string | null
          representative_name: string
          reviewed_at: string | null
          reviewed_by: string | null
          state: string
          status: Database["public"]["Enums"]["verification_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          business_name: string
          city: string
          created_at?: string
          email: string
          gstin?: string | null
          id: string
          is_demo?: boolean
          phone: string
          pickup_address: string
          pickup_city: string
          pickup_pin_code: string
          pickup_state: string
          pin_code: string
          registration_number?: string | null
          rejection_reason?: string | null
          representative_name: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          state: string
          status?: Database["public"]["Enums"]["verification_status"]
          updated_at?: string
        }
        Update: {
          address?: string
          business_name?: string
          city?: string
          created_at?: string
          email?: string
          gstin?: string | null
          id?: string
          is_demo?: boolean
          phone?: string
          pickup_address?: string
          pickup_city?: string
          pickup_pin_code?: string
          pickup_state?: string
          pin_code?: string
          registration_number?: string | null
          rejection_reason?: string | null
          representative_name?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          state?: string
          status?: Database["public"]["Enums"]["verification_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sellers_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sellers_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shipment_packages: {
        Row: {
          id: string
          label: string
          package_no: number
          shipment_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          package_no: number
          shipment_id: string
        }
        Update: {
          id?: string
          label?: string
          package_no?: number
          shipment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipment_packages_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      shipment_route_legs: {
        Row: {
          accepted_at: string | null
          assigned_at: string | null
          assigned_by: string | null
          completed_at: string | null
          from_hub_id: string | null
          id: string
          leg_type: Database["public"]["Enums"]["leg_type"]
          partner_id: string | null
          seq: number
          shipment_id: string
          started_at: string | null
          status: Database["public"]["Enums"]["leg_status"]
          to_hub_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          assigned_at?: string | null
          assigned_by?: string | null
          completed_at?: string | null
          from_hub_id?: string | null
          id?: string
          leg_type: Database["public"]["Enums"]["leg_type"]
          partner_id?: string | null
          seq: number
          shipment_id: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["leg_status"]
          to_hub_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          assigned_at?: string | null
          assigned_by?: string | null
          completed_at?: string | null
          from_hub_id?: string | null
          id?: string
          leg_type?: Database["public"]["Enums"]["leg_type"]
          partner_id?: string | null
          seq?: number
          shipment_id?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["leg_status"]
          to_hub_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shipment_route_legs_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_route_legs_from_hub_id_fkey"
            columns: ["from_hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_route_legs_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "delivery_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_route_legs_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_route_legs_to_hub_id_fkey"
            columns: ["to_hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          current_custodian_id: string | null
          current_custodian_label: string | null
          current_hub_id: string | null
          customer_email: string
          customer_id: string | null
          customer_name: string
          customer_phone: string
          delay_reason: string | null
          delivered_at: string | null
          delivery_address: string
          delivery_scheduled_at: string | null
          destination_city: string
          destination_hub_id: string | null
          destination_pin_code: string
          destination_state: string
          expected_delivery_date: string
          gsm: number
          handling_instructions: string | null
          has_open_issue: boolean
          id: string
          integrity_flag: boolean
          is_delayed: boolean
          is_demo: boolean
          last_location_at: string | null
          last_location_label: string | null
          last_location_lat: number | null
          last_location_lng: number | null
          last_location_source: string | null
          origin_city: string
          origin_hub_id: string | null
          origin_pin_code: string
          origin_state: string
          package_count: number
          paper_size: string
          paper_type: string
          pickup_address: string
          pickup_scheduled_at: string | null
          priority: Database["public"]["Enums"]["shipment_priority"]
          quantity: number
          quantity_unit: string
          rejection_reason: string | null
          route_type: Database["public"]["Enums"]["route_type"] | null
          seller_id: string
          status: Database["public"]["Enums"]["shipment_status"]
          total_weight_kg: number
          tracking_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          current_custodian_id?: string | null
          current_custodian_label?: string | null
          current_hub_id?: string | null
          customer_email: string
          customer_id?: string | null
          customer_name: string
          customer_phone: string
          delay_reason?: string | null
          delivered_at?: string | null
          delivery_address: string
          delivery_scheduled_at?: string | null
          destination_city: string
          destination_hub_id?: string | null
          destination_pin_code: string
          destination_state: string
          expected_delivery_date: string
          gsm: number
          handling_instructions?: string | null
          has_open_issue?: boolean
          id?: string
          integrity_flag?: boolean
          is_delayed?: boolean
          is_demo?: boolean
          last_location_at?: string | null
          last_location_label?: string | null
          last_location_lat?: number | null
          last_location_lng?: number | null
          last_location_source?: string | null
          origin_city: string
          origin_hub_id?: string | null
          origin_pin_code: string
          origin_state: string
          package_count: number
          paper_size: string
          paper_type: string
          pickup_address: string
          pickup_scheduled_at?: string | null
          priority?: Database["public"]["Enums"]["shipment_priority"]
          quantity: number
          quantity_unit: string
          rejection_reason?: string | null
          route_type?: Database["public"]["Enums"]["route_type"] | null
          seller_id: string
          status?: Database["public"]["Enums"]["shipment_status"]
          total_weight_kg: number
          tracking_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          current_custodian_id?: string | null
          current_custodian_label?: string | null
          current_hub_id?: string | null
          customer_email?: string
          customer_id?: string | null
          customer_name?: string
          customer_phone?: string
          delay_reason?: string | null
          delivered_at?: string | null
          delivery_address?: string
          delivery_scheduled_at?: string | null
          destination_city?: string
          destination_hub_id?: string | null
          destination_pin_code?: string
          destination_state?: string
          expected_delivery_date?: string
          gsm?: number
          handling_instructions?: string | null
          has_open_issue?: boolean
          id?: string
          integrity_flag?: boolean
          is_delayed?: boolean
          is_demo?: boolean
          last_location_at?: string | null
          last_location_label?: string | null
          last_location_lat?: number | null
          last_location_lng?: number | null
          last_location_source?: string | null
          origin_city?: string
          origin_hub_id?: string | null
          origin_pin_code?: string
          origin_state?: string
          package_count?: number
          paper_size?: string
          paper_type?: string
          pickup_address?: string
          pickup_scheduled_at?: string | null
          priority?: Database["public"]["Enums"]["shipment_priority"]
          quantity?: number
          quantity_unit?: string
          rejection_reason?: string | null
          route_type?: Database["public"]["Enums"]["route_type"] | null
          seller_id?: string
          status?: Database["public"]["Enums"]["shipment_status"]
          total_weight_kg?: number
          tracking_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "shipments_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_current_custodian_id_fkey"
            columns: ["current_custodian_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_current_hub_id_fkey"
            columns: ["current_hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_destination_hub_id_fkey"
            columns: ["destination_hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_origin_hub_id_fkey"
            columns: ["origin_hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_events: {
        Row: {
          actor_id: string | null
          actor_role: Database["public"]["Enums"]["app_role"] | null
          created_at: string
          event_type: string
          hub_id: string | null
          id: string
          lat: number | null
          lng: number | null
          location_label: string | null
          location_source: string | null
          message: string
          metadata: NonNullable<Json>
          shipment_id: string
          status_from: Database["public"]["Enums"]["shipment_status"] | null
          status_to: Database["public"]["Enums"]["shipment_status"] | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          created_at?: string
          event_type: string
          hub_id?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          location_label?: string | null
          location_source?: string | null
          message: string
          metadata?: NonNullable<Json>
          shipment_id: string
          status_from?: Database["public"]["Enums"]["shipment_status"] | null
          status_to?: Database["public"]["Enums"]["shipment_status"] | null
        }
        Update: {
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          created_at?: string
          event_type?: string
          hub_id?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          location_label?: string | null
          location_source?: string | null
          message?: string
          metadata?: NonNullable<Json>
          shipment_id?: string
          status_from?: Database["public"]["Enums"]["shipment_status"] | null
          status_to?: Database["public"]["Enums"]["shipment_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "tracking_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracking_events_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracking_events_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_user_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          created_at: string
          email: string
          email_confirmed: boolean
          full_name: string
          id: string
          last_sign_in_at: string
          phone: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      app_setting_text: {
        Args: { p_default: string; p_key: string }
        Returns: string
      }
      bootstrap_super_admin: { Args: { p_email: string }; Returns: string }
      can_view_shipment: { Args: { p_shipment: string }; Returns: boolean }
      create_shipment: {
        Args: { p: Json }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          current_custodian_id: string | null
          current_custodian_label: string | null
          current_hub_id: string | null
          customer_email: string
          customer_id: string | null
          customer_name: string
          customer_phone: string
          delay_reason: string | null
          delivered_at: string | null
          delivery_address: string
          delivery_scheduled_at: string | null
          destination_city: string
          destination_hub_id: string | null
          destination_pin_code: string
          destination_state: string
          expected_delivery_date: string
          gsm: number
          handling_instructions: string | null
          has_open_issue: boolean
          id: string
          integrity_flag: boolean
          is_delayed: boolean
          is_demo: boolean
          last_location_at: string | null
          last_location_label: string | null
          last_location_lat: number | null
          last_location_lng: number | null
          last_location_source: string | null
          origin_city: string
          origin_hub_id: string | null
          origin_pin_code: string
          origin_state: string
          package_count: number
          paper_size: string
          paper_type: string
          pickup_address: string
          pickup_scheduled_at: string | null
          priority: Database["public"]["Enums"]["shipment_priority"]
          quantity: number
          quantity_unit: string
          rejection_reason: string | null
          route_type: Database["public"]["Enums"]["route_type"] | null
          seller_id: string
          status: Database["public"]["Enums"]["shipment_status"]
          total_weight_kg: number
          tracking_id: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "shipments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      find_shipment: {
        Args: { p_tracking: string }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          current_custodian_id: string | null
          current_custodian_label: string | null
          current_hub_id: string | null
          customer_email: string
          customer_id: string | null
          customer_name: string
          customer_phone: string
          delay_reason: string | null
          delivered_at: string | null
          delivery_address: string
          delivery_scheduled_at: string | null
          destination_city: string
          destination_hub_id: string | null
          destination_pin_code: string
          destination_state: string
          expected_delivery_date: string
          gsm: number
          handling_instructions: string | null
          has_open_issue: boolean
          id: string
          integrity_flag: boolean
          is_delayed: boolean
          is_demo: boolean
          last_location_at: string | null
          last_location_label: string | null
          last_location_lat: number | null
          last_location_lng: number | null
          last_location_source: string | null
          origin_city: string
          origin_hub_id: string | null
          origin_pin_code: string
          origin_state: string
          package_count: number
          paper_size: string
          paper_type: string
          pickup_address: string
          pickup_scheduled_at: string | null
          priority: Database["public"]["Enums"]["shipment_priority"]
          quantity: number
          quantity_unit: string
          rejection_reason: string | null
          route_type: Database["public"]["Enums"]["route_type"] | null
          seller_id: string
          status: Database["public"]["Enums"]["shipment_status"]
          total_weight_kg: number
          tracking_id: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "shipments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      has_role: {
        Args: { roles: Database["public"]["Enums"]["app_role"][] }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      link_customer_shipments_for: { Args: { p_user: string }; Returns: number }
      link_my_shipments: { Args: Record<PropertyKey, never>; Returns: number }
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
      my_hub_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      my_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      notify_parties: {
        Args: {
          p_body: string
          p_email_template?: string
          p_event_id?: string
          p_shipment: Omit<
            Database["public"]["Tables"]["shipments"]["Row"],
            Database["public"]["Tables"]["shipments"]["ComputedFields"]
          >
          p_title: string
          p_type: string
        }
        Returns: undefined
      }
      notify_role: {
        Args: {
          p_body: string
          p_link?: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_shipment: string
          p_title: string
          p_type: string
        }
        Returns: undefined
      }
      notify_user: {
        Args: {
          p_body: string
          p_link?: string
          p_shipment: string
          p_title: string
          p_type: string
          p_user: string
        }
        Returns: undefined
      }
      queue_email: {
        Args: {
          p_extra?: Json
          p_recipient: string
          p_shipment: Omit<
            Database["public"]["Tables"]["shipments"]["Row"],
            Database["public"]["Tables"]["shipments"]["ComputedFields"]
          >
          p_template: string
        }
        Returns: undefined
      }
      register_seller_document: {
        Args: { p_doc_type: string; p_file_name: string; p_path: string }
        Returns: {
          doc_type: string
          file_name: string
          id: string
          seller_id: string
          storage_path: string
          uploaded_at: string
        }
        SetofOptions: {
          from: "*"
          to: "seller_documents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_partner: {
        Args: {
          p_decision: Database["public"]["Enums"]["verification_status"]
          p_partner: string
          p_reason?: string
        }
        Returns: {
          created_at: string
          full_name: string
          id: string
          is_demo: boolean
          phone: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          service_area: string
          service_states: string[]
          status: Database["public"]["Enums"]["verification_status"]
          vehicle_number: string | null
          vehicle_type: string
        }
        SetofOptions: {
          from: "*"
          to: "delivery_partners"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_seller: {
        Args: {
          p_decision: Database["public"]["Enums"]["verification_status"]
          p_reason?: string
          p_seller: string
        }
        Returns: {
          address: string
          business_name: string
          city: string
          created_at: string
          email: string
          gstin: string | null
          id: string
          is_demo: boolean
          phone: string
          pickup_address: string
          pickup_city: string
          pickup_pin_code: string
          pickup_state: string
          pin_code: string
          registration_number: string | null
          rejection_reason: string | null
          representative_name: string
          reviewed_at: string | null
          reviewed_by: string | null
          state: string
          status: Database["public"]["Enums"]["verification_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "sellers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_account_status: {
        Args: { p_reason?: string; p_status: string; p_user: string }
        Returns: undefined
      }
      set_user_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user: string
        }
        Returns: undefined
      }
      shipment_action: {
        Args: {
          p?: Json
          p_action: string
          p_expected_status?: Database["public"]["Enums"]["shipment_status"]
          p_shipment: string
        }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          current_custodian_id: string | null
          current_custodian_label: string | null
          current_hub_id: string | null
          customer_email: string
          customer_id: string | null
          customer_name: string
          customer_phone: string
          delay_reason: string | null
          delivered_at: string | null
          delivery_address: string
          delivery_scheduled_at: string | null
          destination_city: string
          destination_hub_id: string | null
          destination_pin_code: string
          destination_state: string
          expected_delivery_date: string
          gsm: number
          handling_instructions: string | null
          has_open_issue: boolean
          id: string
          integrity_flag: boolean
          is_delayed: boolean
          is_demo: boolean
          last_location_at: string | null
          last_location_label: string | null
          last_location_lat: number | null
          last_location_lng: number | null
          last_location_source: string | null
          origin_city: string
          origin_hub_id: string | null
          origin_pin_code: string
          origin_state: string
          package_count: number
          paper_size: string
          paper_type: string
          pickup_address: string
          pickup_scheduled_at: string | null
          priority: Database["public"]["Enums"]["shipment_priority"]
          quantity: number
          quantity_unit: string
          rejection_reason: string | null
          route_type: Database["public"]["Enums"]["route_type"] | null
          seller_id: string
          status: Database["public"]["Enums"]["shipment_status"]
          total_weight_kg: number
          tracking_id: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "shipments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shipment_participants: { Args: { p_shipment: string }; Returns: Json }
      status_label: {
        Args: { s: Database["public"]["Enums"]["shipment_status"] }
        Returns: string
      }
      submit_partner_application: {
        Args: { p: Json }
        Returns: {
          created_at: string
          full_name: string
          id: string
          is_demo: boolean
          phone: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          service_area: string
          service_states: string[]
          status: Database["public"]["Enums"]["verification_status"]
          vehicle_number: string | null
          vehicle_type: string
        }
        SetofOptions: {
          from: "*"
          to: "delivery_partners"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_seller_application: {
        Args: { p: Json }
        Returns: {
          address: string
          business_name: string
          city: string
          created_at: string
          email: string
          gstin: string | null
          id: string
          is_demo: boolean
          phone: string
          pickup_address: string
          pickup_city: string
          pickup_pin_code: string
          pickup_state: string
          pin_code: string
          registration_number: string | null
          rejection_reason: string | null
          representative_name: string
          reviewed_at: string | null
          reviewed_by: string | null
          state: string
          status: Database["public"]["Enums"]["verification_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "sellers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_app_setting: {
        Args: { p_key: string; p_value: Json }
        Returns: undefined
      }
      update_my_profile: {
        Args: { p_full_name: string; p_phone: string }
        Returns: undefined
      }
      upsert_hub: {
        Args: { p: Json }
        Returns: {
          address: string
          city: string
          created_at: string
          hub_code: string
          id: string
          is_active: boolean
          is_demo: boolean
          name: string
          operator_id: string | null
          pin_code: string
          state: string
        }
        SetofOptions: {
          from: "*"
          to: "hubs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      write_audit: {
        Args: {
          p_action: string
          p_details?: Json
          p_entity: string
          p_entity_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "super_admin"
        | "admin"
        | "coordinator"
        | "seller"
        | "hub_operator"
        | "delivery_partner"
        | "customer"
      leg_status:
        | "assigned"
        | "accepted"
        | "in_progress"
        | "completed"
        | "cancelled"
      leg_type: "direct" | "pickup" | "linehaul" | "last_mile"
      package_condition: "good" | "damaged" | "missing_items"
      route_type: "direct" | "single_hub" | "multi_hub"
      shipment_priority: "standard" | "express" | "urgent"
      shipment_status:
        | "pending_approval"
        | "approved"
        | "rejected"
        | "pickup_scheduled"
        | "picked_up"
        | "at_origin_hub"
        | "dispatched"
        | "in_transit"
        | "at_destination_hub"
        | "out_for_delivery"
        | "awaiting_receipt_confirmation"
        | "delivered"
        | "cancelled"
      verification_status:
        | "pending"
        | "under_review"
        | "approved"
        | "rejected"
        | "suspended"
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
    Enums: {
      app_role: [
        "super_admin",
        "admin",
        "coordinator",
        "seller",
        "hub_operator",
        "delivery_partner",
        "customer",
      ],
      leg_status: [
        "assigned",
        "accepted",
        "in_progress",
        "completed",
        "cancelled",
      ],
      leg_type: ["direct", "pickup", "linehaul", "last_mile"],
      package_condition: ["good", "damaged", "missing_items"],
      route_type: ["direct", "single_hub", "multi_hub"],
      shipment_priority: ["standard", "express", "urgent"],
      shipment_status: [
        "pending_approval",
        "approved",
        "rejected",
        "pickup_scheduled",
        "picked_up",
        "at_origin_hub",
        "dispatched",
        "in_transit",
        "at_destination_hub",
        "out_for_delivery",
        "awaiting_receipt_confirmation",
        "delivered",
        "cancelled",
      ],
      verification_status: [
        "pending",
        "under_review",
        "approved",
        "rejected",
        "suspended",
      ],
    },
  },
} as const
