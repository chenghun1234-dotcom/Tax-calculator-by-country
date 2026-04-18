import { serve } from "https://deno.land/std@0.177.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1"

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? ""
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? ""
const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") ?? ""

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-rapidapi-key",
}

async function classifyJapanTax(itemName: string, isDiningOut: boolean): Promise<{ rate: number, reason: string }> {
  if (isDiningOut) {
    return { rate: 0.10, reason: "Standard Rate (Dining Out)" }
  }

  // Real-time classification using Groq for ultra-low latency (< 200ms)
  const prompt = `
    Analyze the following Japanese product and determine if it qualifies for the 8% reduced tax rate.
    Product: ${itemName}
    Rules:
    - 8% for food and non-alcoholic beverages (excluding dining out).
    - 8% for newspapers published more than twice a week by subscription.
    - 10% for everything else (including alcohol and services).
    
    Return only JSON: {"rate": 0.08 or 0.10, "reason": "short explanation"}
  `

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      }),
    })

    const data = await response.json()
    const result = JSON.parse(data.choices[0].message.content)
    return result
  } catch (error) {
    console.error("Groq classification failed:", error)
    return { rate: 0.10, reason: "Fallback to Standard Rate" }
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  try {
    const { country_code, amount, zip_code, item_name, is_dining_out } = await req.json()

    let taxRate = 0
    let taxName = "Tax"
    let metadata: any = {}

    if (country_code === "US") {
      // US Tax Logic: Zip Code based lookup
      if (!zip_code) throw new Error("zip_code is required for US")
      
      const { data, error } = await supabase
        .from("us_tax_index")
        .select("combined_rate, state_code")
        .eq("zip_code", zip_code)
        .single()

      if (error || !data) {
        // Fallback or handle missing zip code
        taxRate = 0.06 // 6% base fallback
        metadata.info = "Zip code not found in index, using default fallback."
      } else {
        taxRate = data.combined_rate
        metadata.state_code = data.state_code
      }
      taxName = "Sales Tax"

    } else if (country_code === "JP") {
      // Japan Tax Logic: Reduced tax rate classification
      const { data: config } = await supabase
        .from("global_tax_config")
        .select("standard_rate, reduced_rate, tax_name")
        .eq("country_code", "JP")
        .single()

      taxName = config?.tax_name ?? "Consumption Tax"

      if (item_name) {
        const classification = await classifyJapanTax(item_name, is_dining_out || false)
        taxRate = classification.rate
        metadata.classification_reason = classification.reason
      } else {
        taxRate = config?.standard_rate ?? 0.10
      }

    } else {
      // General Logic (KR, etc.)
      const { data: config } = await supabase
        .from("global_tax_config")
        .select("standard_rate, tax_name")
        .eq("country_code", country_code)
        .single()

      if (!config) throw new Error("Country not supported")
      
      taxRate = config.standard_rate
      taxName = config.tax_name
    }

    const taxAmount = amount * taxRate
    const totalAmount = amount + taxAmount

    const responseData = {
      country_code,
      calculation: {
        base_amount: amount,
        tax_rate: taxRate,
        tax_amount: Number(taxAmount.toFixed(2)),
        total_amount: Number(totalAmount.toFixed(2)),
      },
      metadata: {
        tax_name: taxName,
        last_updated: new Date().toISOString().split("T")[0],
        ...metadata
      }
    }

    return new Response(JSON.stringify(responseData), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    })

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    })
  }
})
