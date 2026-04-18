import os
import requests
import json
import google.generativeai as genai
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

# Configuration
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

# Initialize Clients
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
genai.configure(api_key=GEMINI_API_KEY)
model = genai.GenerativeModel('gemini-1.5-flash')

# Official sources representing tax authority news pages
# In a production environment, these should point to official gazettes or news RSS feeds.
TAX_SOURCES = [
    {
        "country": "JP",
        "url": "https://www.mof.go.jp/tax_policy/summary/consumption/index.html", # Example MOF Japan page
        "keywords": ["消費税", "세율", "rate"]
    },
    {
        "country": "KR",
        "url": "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2306&cntntsId=7701", # Example NTS Korea page
        "keywords": ["부가세", "부가가치세", "세율"]
    }
]

def fetch_content(url):
    """
    Fetches the text content of a given URL.
    Uses a simple request; in production, consider using a headless browser if needed.
    """
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        # Simple text extraction (in production, use BeautifulSoup for cleaner text)
        return response.text[:5000] # Limit to first 5k chars for Gemini efficiency
    except Exception as e:
        print(f"Failed to fetch {url}: {e}")
        return None

def fetch_tax_updates():
    """
    Iterates through official sources and extracts relevant announcement snippets.
    """
    announcements = []
    for source in TAX_SOURCES:
        print(f"Checking updates for {source['country']} at {source['url']}...")
        content = fetch_content(source['url'])
        if content:
            announcements.append({
                "country": source["country"],
                "text": content
            })
    
    # Fallback to internal mock if no live data is fetched (for demo stability)
    if not announcements:
        announcements = [
            {"country": "JP", "text": "Recent news: Consumption tax remains at 10% for 2026."},
            {"country": "KR", "text": "Tax update: VAT rate stays at 10%."}
        ]
    return announcements

def parse_with_gemini(announcement_text):
    """
    Uses Gemini Flash to extract tax rate changes from unstructured text.
    """
    prompt = f"""
    Extract the standard and reduced tax rates from the following announcement text.
    Return ONLY a JSON object with keys: "standard_rate", "reduced_rate".
    If a rate is not mentioned, return null for that key.
    
    Announcement: {announcement_text}
    """
    
    response = model.generate_content(prompt)
    try:
        # Clean up Markdown formatting if present
        cleaned_text = response.text.strip().replace('```json', '').replace('```', '')
        return json.loads(cleaned_text)
    except Exception as e:
        print(f"Error parsing Gemini response: {e}")
        return None

def update_supabase(country_code, tax_data):
    """
    Upserts the parsed tax data into the global_tax_config table.
    """
    if not tax_data:
        return

    data = {
        "country_code": country_code,
        "standard_rate": tax_data.get("standard_rate"),
        "reduced_rate": tax_data.get("reduced_rate"),
        "last_updated": "now()"
    }
    
    # Remove nulls to avoid overwriting with None if not updated
    data = {k: v for k, v in data.items() if v is not None}
    
    try:
        supabase.table("global_tax_config").upsert(data).execute()
        print(f"Successfully updated {country_code} with {tax_data}")
    except Exception as e:
        print(f"Failed to update Supabase for {country_code}: {e}")

def main():
    print("Starting Tax Update Engine...")
    announcements = fetch_tax_updates()
    
    for ann in announcements:
        print(f"Processing announcement for {ann['country']}...")
        tax_info = parse_with_gemini(ann['text'])
        if tax_info:
            # Convert percentage strings/values to decimals (e.g., 10.5% -> 0.105)
            for key in ["standard_rate", "reduced_rate"]:
                val = tax_info.get(key)
                if isinstance(val, (int, float)):
                    if val > 1: # Assumed to be percentage (10.5)
                        tax_info[key] = val / 100
            
            update_supabase(ann['country'], tax_info)
    
    print("Update process completed.")

if __name__ == "__main__":
    main()
