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
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          ip_address: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      addresses: {
        Row: {
          address_line1: string
          address_line2: string | null
          address_type: string
          city: string
          created_at: string
          full_name: string
          id: string
          is_default: boolean
          phone: string
          pincode: string
          state: string
          user_id: string
        }
        Insert: {
          address_line1: string
          address_line2?: string | null
          address_type: string
          city: string
          created_at?: string
          full_name: string
          id?: string
          is_default?: boolean
          phone: string
          pincode: string
          state: string
          user_id: string
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          address_type?: string
          city?: string
          created_at?: string
          full_name?: string
          id?: string
          is_default?: boolean
          phone?: string
          pincode?: string
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "addresses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          branch_id: string | null
          concerns: string | null
          created_at: string
          customer_name: string
          email: string | null
          id: string
          phone: string
          preferred_date: string
          status: string
        }
        Insert: {
          branch_id?: string | null
          concerns?: string | null
          created_at?: string
          customer_name: string
          email?: string | null
          id?: string
          phone: string
          preferred_date: string
          status?: string
        }
        Update: {
          branch_id?: string | null
          concerns?: string | null
          created_at?: string
          customer_name?: string
          email?: string | null
          id?: string
          phone?: string
          preferred_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_inventory: {
        Row: {
          available_quantity: number
          branch_id: string
          id: string
          reserved_quantity: number
          updated_at: string
          variant_id: string
        }
        Insert: {
          available_quantity?: number
          branch_id: string
          id?: string
          reserved_quantity?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          available_quantity?: number
          branch_id?: string
          id?: string
          reserved_quantity?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_inventory_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_inventory_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string
          branch_name: string
          city: string
          created_at: string
          deleted_at: string | null
          email: string | null
          id: string
          is_active: boolean
          phone: string | null
          pincode: string
          state: string
          updated_at: string
        }
        Insert: {
          address: string
          branch_name: string
          city: string
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          phone?: string | null
          pincode: string
          state: string
          updated_at?: string
        }
        Update: {
          address?: string
          branch_name?: string
          city?: string
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          phone?: string | null
          pincode?: string
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
      brands: {
        Row: {
          brand_name: string
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          is_active: boolean
          logo_url: string | null
          updated_at: string
        }
        Insert: {
          brand_name: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          updated_at?: string
        }
        Update: {
          brand_name?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      cart: {
        Row: {
          created_at: string
          id: string
          lens_package_id: string | null
          lens_type_id: string | null
          prescription: Json | null
          quantity: number
          updated_at: string
          user_id: string
          variant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          lens_package_id?: string | null
          lens_type_id?: string | null
          prescription?: Json | null
          quantity: number
          updated_at?: string
          user_id: string
          variant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          lens_package_id?: string | null
          lens_type_id?: string | null
          prescription?: Json | null
          quantity?: number
          updated_at?: string
          user_id?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_lens_package_id_fkey"
            columns: ["lens_package_id"]
            isOneToOne: false
            referencedRelation: "lens_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_lens_type_id_fkey"
            columns: ["lens_type_id"]
            isOneToOne: false
            referencedRelation: "lens_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          category_name: string
          created_at: string
          deleted_at: string | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          updated_at: string
        }
        Insert: {
          category_name: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          category_name?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      face_analysis: {
        Row: {
          confidence_score: number | null
          created_at: string
          detected_shape: string
          id: string
          image_url: string | null
          user_id: string | null
        }
        Insert: {
          confidence_score?: number | null
          created_at?: string
          detected_shape: string
          id?: string
          image_url?: string | null
          user_id?: string | null
        }
        Update: {
          confidence_score?: number | null
          created_at?: string
          detected_shape?: string
          id?: string
          image_url?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "face_analysis_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_transactions: {
        Row: {
          branch_inventory_id: string
          created_at: string
          id: string
          performed_by: string
          quantity: number
          reference_id: string | null
          remarks: string | null
          transaction_type: Database["public"]["Enums"]["inventory_transaction_type"]
        }
        Insert: {
          branch_inventory_id: string
          created_at?: string
          id?: string
          performed_by: string
          quantity: number
          reference_id?: string | null
          remarks?: string | null
          transaction_type: Database["public"]["Enums"]["inventory_transaction_type"]
        }
        Update: {
          branch_inventory_id?: string
          created_at?: string
          id?: string
          performed_by?: string
          quantity?: number
          reference_id?: string | null
          remarks?: string | null
          transaction_type?: Database["public"]["Enums"]["inventory_transaction_type"]
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_branch_inventory_id_fkey"
            columns: ["branch_inventory_id"]
            isOneToOne: false
            referencedRelation: "branch_inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          cgst: number
          id: string
          igst: number
          invoice_date: string
          invoice_number: string
          invoice_pdf_url: string | null
          order_id: string
          payment_method: string | null
          sgst: number
        }
        Insert: {
          cgst?: number
          id?: string
          igst?: number
          invoice_date?: string
          invoice_number: string
          invoice_pdf_url?: string | null
          order_id: string
          payment_method?: string | null
          sgst?: number
        }
        Update: {
          cgst?: number
          id?: string
          igst?: number
          invoice_date?: string
          invoice_number?: string
          invoice_pdf_url?: string | null
          order_id?: string
          payment_method?: string | null
          sgst?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      lens_options: {
        Row: {
          additional_price: number
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          lens_name: string
        }
        Insert: {
          additional_price?: number
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          lens_name: string
        }
        Update: {
          additional_price?: number
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          lens_name?: string
        }
        Relationships: []
      }
      lens_package_prices: {
        Row: {
          created_at: string
          id: string
          lens_option_id: string
          lens_package_id: string
          price: number
        }
        Insert: {
          created_at?: string
          id?: string
          lens_option_id: string
          lens_package_id: string
          price: number
        }
        Update: {
          created_at?: string
          id?: string
          lens_option_id?: string
          lens_package_id?: string
          price?: number
        }
        Relationships: [
          {
            foreignKeyName: "lens_package_prices_lens_option_id_fkey"
            columns: ["lens_option_id"]
            isOneToOne: false
            referencedRelation: "lens_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lens_package_prices_lens_package_id_fkey"
            columns: ["lens_package_id"]
            isOneToOne: false
            referencedRelation: "lens_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      lens_packages: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          price?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          updated_at?: string
        }
        Relationships: []
      }
      offer_products: {
        Row: {
          created_at: string
          id: string
          offer_id: string
          variant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          offer_id: string
          variant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          offer_id?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_products_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_products_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          coupon_code: string | null
          created_at: string
          deleted_at: string | null
          discount_value: number
          end_date: string
          id: string
          is_active: boolean
          offer_name: string
          offer_type: string
          start_date: string
        }
        Insert: {
          coupon_code?: string | null
          created_at?: string
          deleted_at?: string | null
          discount_value: number
          end_date: string
          id?: string
          is_active?: boolean
          offer_name: string
          offer_type: string
          start_date: string
        }
        Update: {
          coupon_code?: string | null
          created_at?: string
          deleted_at?: string | null
          discount_value?: number
          end_date?: string
          id?: string
          is_active?: boolean
          offer_name?: string
          offer_type?: string
          start_date?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          custom_item_name: string | null
          id: string
          lens_package_id: string | null
          lens_type_id: string | null
          order_id: string
          prescription: Json | null
          prescription_status: string | null
          quantity: number
          total_price: number
          unit_price: number
          variant_id: string | null
        }
        Insert: {
          custom_item_name?: string | null
          id?: string
          lens_package_id?: string | null
          lens_type_id?: string | null
          order_id: string
          prescription?: Json | null
          prescription_status?: string | null
          quantity: number
          total_price: number
          unit_price: number
          variant_id?: string | null
        }
        Update: {
          custom_item_name?: string | null
          id?: string
          lens_package_id?: string | null
          lens_type_id?: string | null
          order_id?: string
          prescription?: Json | null
          prescription_status?: string | null
          quantity?: number
          total_price?: number
          unit_price?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_lens_package_id_fkey"
            columns: ["lens_package_id"]
            isOneToOne: false
            referencedRelation: "lens_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_lens_type_id_fkey"
            columns: ["lens_type_id"]
            isOneToOne: false
            referencedRelation: "lens_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address_id: string
          branch_id: string
          created_at: string
          deleted_at: string | null
          delivery_charge: number
          discount: number
          grand_total: number
          gst: number
          id: string
          order_number: string
          order_status: Database["public"]["Enums"]["order_status"]
          payment_method: string | null
          payment_status: string
          prescription_status: string | null
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          subtotal: number
          user_id: string
        }
        Insert: {
          address_id: string
          branch_id: string
          created_at?: string
          deleted_at?: string | null
          delivery_charge?: number
          discount?: number
          grand_total?: number
          gst?: number
          id?: string
          order_number: string
          order_status?: Database["public"]["Enums"]["order_status"]
          payment_method?: string | null
          payment_status?: string
          prescription_status?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          subtotal?: number
          user_id: string
        }
        Update: {
          address_id?: string
          branch_id?: string
          created_at?: string
          deleted_at?: string | null
          delivery_charge?: number
          discount?: number
          grand_total?: number
          gst?: number
          id?: string
          order_number?: string
          order_status?: Database["public"]["Enums"]["order_status"]
          payment_method?: string | null
          payment_status?: string
          prescription_status?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          subtotal?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          order_id: string
          paid_at: string | null
          payment_method: string
          payment_status: string
          transaction_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          order_id: string
          paid_at?: string | null
          payment_method: string
          payment_status: string
          transaction_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          order_id?: string
          paid_at?: string | null
          payment_method?: string
          payment_status?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      prescriptions: {
        Row: {
          add_od: string | null
          add_os: string | null
          axis_od: string | null
          axis_os: string | null
          branch_id: string | null
          created_at: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          cyl_od: string | null
          cyl_os: string | null
          details: Json | null
          id: string
          image_url: string | null
          name: string | null
          notes: string | null
          optometrist_name: string | null
          pd: string | null
          prescription_type: string
          sph_od: string | null
          sph_os: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          add_od?: string | null
          add_os?: string | null
          axis_od?: string | null
          axis_os?: string | null
          branch_id?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          cyl_od?: string | null
          cyl_os?: string | null
          details?: Json | null
          id?: string
          image_url?: string | null
          name?: string | null
          notes?: string | null
          optometrist_name?: string | null
          pd?: string | null
          prescription_type?: string
          sph_od?: string | null
          sph_os?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          add_od?: string | null
          add_os?: string | null
          axis_od?: string | null
          axis_os?: string | null
          branch_id?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          cyl_od?: string | null
          cyl_os?: string | null
          details?: Json | null
          id?: string
          image_url?: string | null
          name?: string | null
          notes?: string | null
          optometrist_name?: string | null
          pd?: string | null
          prescription_type?: string
          sph_od?: string | null
          sph_os?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prescriptions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt_text: string | null
          created_at: string
          display_order: number
          id: string
          image_url: string
          is_primary: boolean
          variant_id: string
        }
        Insert: {
          alt_text?: string | null
          created_at?: string
          display_order?: number
          id?: string
          image_url: string
          is_primary?: boolean
          variant_id: string
        }
        Update: {
          alt_text?: string | null
          created_at?: string
          display_order?: number
          id?: string
          image_url?: string
          is_primary?: boolean
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          images: Json
          is_approved: boolean
          order_id: string
          product_variant_id: string
          rating: number
          user_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          images?: Json
          is_approved?: boolean
          order_id: string
          product_variant_id: string
          rating: number
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          images?: Json
          is_approved?: boolean
          order_id?: string
          product_variant_id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_variant_id_fkey"
            columns: ["product_variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          average_rating: number
          barcode: string | null
          color: string
          created_at: string
          frame_size: string | null
          id: string
          is_active: boolean
          model_3d_url: string | null
          mrp: number
          product_id: string
          review_count: number
          selling_price: number
          sku: string
          updated_at: string
          weight: number | null
        }
        Insert: {
          average_rating?: number
          barcode?: string | null
          color: string
          created_at?: string
          frame_size?: string | null
          id?: string
          is_active?: boolean
          model_3d_url?: string | null
          mrp?: number
          product_id: string
          review_count?: number
          selling_price?: number
          sku: string
          updated_at?: string
          weight?: number | null
        }
        Update: {
          average_rating?: number
          barcode?: string | null
          color?: string
          created_at?: string
          frame_size?: string | null
          id?: string
          is_active?: boolean
          model_3d_url?: string | null
          mrp?: number
          product_id?: string
          review_count?: number
          selling_price?: number
          sku?: string
          updated_at?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          average_rating: number
          brand_id: string
          category_id: string
          created_at: string
          deleted_at: string | null
          description: string | null
          frame_material: string | null
          frame_shape: string
          gender: string
          id: string
          is_active: boolean
          is_featured: boolean
          model_number: string
          product_name: string
          review_count: number
          updated_at: string
        }
        Insert: {
          average_rating?: number
          brand_id: string
          category_id: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          frame_material?: string | null
          frame_shape: string
          gender?: string
          id?: string
          is_active?: boolean
          is_featured?: boolean
          model_number: string
          product_name: string
          review_count?: number
          updated_at?: string
        }
        Update: {
          average_rating?: number
          brand_id?: string
          category_id?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          frame_material?: string | null
          frame_shape?: string
          gender?: string
          id?: string
          is_active?: boolean
          is_featured?: boolean
          model_number?: string
          product_name?: string
          review_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          role_name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          role_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          role_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      stock_transfers: {
        Row: {
          completed_at: string | null
          created_at: string
          destination_branch_id: string
          id: string
          initiated_by: string
          quantity: number
          received_by: string | null
          source_branch_id: string
          transfer_status: Database["public"]["Enums"]["transfer_status"]
          variant_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          destination_branch_id: string
          id?: string
          initiated_by: string
          quantity: number
          received_by?: string | null
          source_branch_id: string
          transfer_status?: Database["public"]["Enums"]["transfer_status"]
          variant_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          destination_branch_id?: string
          id?: string
          initiated_by?: string
          quantity?: number
          received_by?: string | null
          source_branch_id?: string
          transfer_status?: Database["public"]["Enums"]["transfer_status"]
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfers_destination_branch_id_fkey"
            columns: ["destination_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_source_branch_id_fkey"
            columns: ["source_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          contact_person: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          phone: string | null
          supplier_name: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          phone?: string | null
          supplier_name: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          phone?: string | null
          supplier_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          branch_id: string | null
          created_at: string
          deleted_at: string | null
          email: string
          full_name: string
          gender: string | null
          id: string
          is_active: boolean
          phone: string | null
          profile_image: string | null
          role_id: string
          updated_at: string
        }
        Insert: {
          branch_id?: string | null
          created_at?: string
          deleted_at?: string | null
          email: string
          full_name: string
          gender?: string | null
          id: string
          is_active?: boolean
          phone?: string | null
          profile_image?: string | null
          role_id: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string
          full_name?: string
          gender?: string | null
          id?: string
          is_active?: boolean
          phone?: string | null
          profile_image?: string | null
          role_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      wishlists: {
        Row: {
          created_at: string
          id: string
          user_id: string
          variant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          user_id: string
          variant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlists_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wishlists_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      branch_inventory_summary: {
        Row: {
          available_quantity: number | null
          branch_id: string | null
          branch_name: string | null
          color: string | null
          product_name: string | null
          reserved_quantity: number | null
          sku: string | null
          variant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "branch_inventory_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_inventory_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_sales: {
        Row: {
          branch_id: string | null
          branch_name: string | null
          order_count: number | null
          revenue: number | null
          sale_date: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_purchase_history: {
        Row: {
          last_order_at: string | null
          lifetime_value: number | null
          total_orders: number | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      low_stock_products: {
        Row: {
          available_quantity: number | null
          branch_id: string | null
          branch_name: string | null
          color: string | null
          product_name: string | null
          reserved_quantity: number | null
          sku: string | null
          variant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "branch_inventory_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_inventory_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_summary: {
        Row: {
          order_count: number | null
          revenue: number | null
          sale_date: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      auth_branch_id: { Args: never; Returns: string }
      auth_role_name: { Args: never; Returns: string }
      complete_stock_transfer: {
        Args: { p_received_by: string; p_transfer_id: string }
        Returns: Json
      }
      initiate_stock_transfer: {
        Args: {
          p_destination_branch_id: string
          p_initiated_by: string
          p_quantity: number
          p_source_branch_id: string
          p_variant_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      inventory_transaction_type:
        | "STOCK_RECEIVED"
        | "ONLINE_SALE"
        | "OFFLINE_SALE"
        | "ADJUSTMENT_INCREASE"
        | "ADJUSTMENT_DECREASE"
        | "TRANSFER_OUT"
        | "TRANSFER_IN"
      order_status:
        | "Pending"
        | "Confirmed"
        | "Processing"
        | "Ready for Dispatch"
        | "Shipped"
        | "Delivered"
        | "Cancelled"
      transfer_status: "Pending" | "In Transit" | "Completed" | "Cancelled"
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
      inventory_transaction_type: [
        "STOCK_RECEIVED",
        "ONLINE_SALE",
        "OFFLINE_SALE",
        "ADJUSTMENT_INCREASE",
        "ADJUSTMENT_DECREASE",
        "TRANSFER_OUT",
        "TRANSFER_IN",
      ],
      order_status: [
        "Pending",
        "Confirmed",
        "Processing",
        "Ready for Dispatch",
        "Shipped",
        "Delivered",
        "Cancelled",
      ],
      transfer_status: ["Pending", "In Transit", "Completed", "Cancelled"],
    },
  },
} as const
