import { BankData, CustomerData, Mandate, AchDebit } from "../types";
import { DatabaseService } from "./databaseService";

const getBaseUrl = (key: string) => key.trim().startsWith('sk_test') ? "https://api-test.lotuspay.com/v1" : "https://api.lotuspay.com/v1";

const headers = (key: string) => {
    return {
        'Authorization': 'Basic ' + btoa(key.trim() + ':'),
        'Content-Type': 'application/json'
    };
};

const fetchWithRetry = async (url: string, options: any, retries = 3, backoff = 300): Promise<Response> => {
    try {
        // Remove Content-Type for GET requests to avoid CORS preflight issues on some endpoints
        const finalOptions = { ...options };
        if (options.method === 'GET' && finalOptions.headers['Content-Type']) {
             delete finalOptions.headers['Content-Type'];
        }

        const res = await fetch(url, finalOptions);
        if (!res.ok) {
            if ((res.status === 429 || res.status >= 500) && retries > 0) {
                await new Promise(r => setTimeout(r, backoff));
                return fetchWithRetry(url, options, retries - 1, backoff * 2);
            }
            if (res.status === 404) return res;
            
            // Try to read error body
            let errorMsg = `API Error: ${res.status} ${res.statusText}`;
            try {
                const errJson = await res.json();
                if (errJson.error && errJson.error.message) errorMsg += ` - ${errJson.error.message}`;
            } catch(e) {}
            
            throw new Error(errorMsg);
        }
        return res;
    } catch (e: any) {
        if (retries > 0) {
            await new Promise(r => setTimeout(r, backoff));
            return fetchWithRetry(url, options, retries - 1, backoff * 2);
        }
        throw e;
    }
};

const batchProcess = async <T>(
    items: any[], 
    idKey: string, 
    fetcher: (id: string) => Promise<T | null>, 
    batchSize: number = 5,
    delayMs: number = 100
): Promise<T[]> => {
    const results: T[] = [];
    for (let i = 0; i < items.length; i += batchSize) {
        const chunk = items.slice(i, i + batchSize);
        const promises = chunk.map(item => {
            const id = typeof item === 'string' ? item : item[idKey];
            return fetcher(id);
        });
        
        const chunkResults = await Promise.all(promises);
        chunkResults.forEach(r => { if(r) results.push(r); });
        
        if (i + batchSize < items.length) {
            await new Promise(r => setTimeout(r, delayMs));
        }
    }
    return results;
};

export const mapApiDebit = (d: any): any => {
    let mandateId = '';
    // Handle Mandate ID extraction robustly
    if (d.mandate) {
        if (typeof d.mandate === 'string') mandateId = d.mandate;
        else if (d.mandate && d.mandate.id) mandateId = d.mandate.id;
    } else if (d.mandate_id) {
        mandateId = d.mandate_id;
    }

    const date = d.date_charge || d.date || d.created_at;
    const amount = Number(d.amount) || 0;

    // We use undefined for missing fields so that Object merge in DB service doesn't overwrite existing local data with nulls
    return {
        ...d,
        id: d.id,
        status: d.status,
        amount: amount,
        date: date,
        date_charge: date,
        mandate_id: mandateId,
        umrn: d.umrn || undefined,
        utr: d.utr || undefined,
        reference_creditor: d.reference_creditor || undefined,
        debtor_account_name: d.debtor_account_name || undefined
    };
};

export const LotusService = {
  getCustomer: async (apiKey: string, customerId: string) => {
    try {
      const res = await fetchWithRetry(`${getBaseUrl(apiKey)}/customers/${customerId}`, {
        method: 'GET',
        headers: { 'Authorization': headers(apiKey)['Authorization'] }
      });
      if (!res.ok) return null;
      const json = await res.json();
      if (json.id) await DatabaseService.upsertCustomer(json);
      return json;
    } catch (e) { return null; }
  },
  
  getCustomers: async (apiKey: string, limit: number, skip: number) => {
     const page = Math.floor(skip / limit) + 1;
     return LotusService.fetchList(apiKey, 'customers', limit, page);
  },

  getBankAccount: async (apiKey: string, accountId: string) => {
    try {
        const res = await fetchWithRetry(`${getBaseUrl(apiKey)}/bank_accounts/${accountId}`, {
            method: 'GET',
            headers: { 'Authorization': headers(apiKey)['Authorization'] }
        });
        if (!res.ok) return null;
        return await res.json();
    } catch(e) { return null; }
  },

  getMandate: async (apiKey: string, mandateId: string) => {
     try {
         const res = await fetchWithRetry(`${getBaseUrl(apiKey)}/mandates/${mandateId}`, {
             method: 'GET',
             headers: { 'Authorization': headers(apiKey)['Authorization'] }
         });
         if (!res.ok) return null;
         const json = await res.json();
         if(json.id) await DatabaseService.upsertMandate(json);
         return json;
     } catch(e) { return null; }
  },

  getAchDebit: async (apiKey: string, debitId: string) => {
    try {
        const res = await fetchWithRetry(`${getBaseUrl(apiKey)}/ach_debits/${debitId}`, {
            method: 'GET',
            headers: { 'Authorization': headers(apiKey)['Authorization'] }
        });
        if (!res.ok) return null;
        const json = await res.json();
        if (json.id) {
            const mapped = mapApiDebit(json);
            await DatabaseService.bulkUpsertDebits([mapped]);
            return mapped;
        }
        return null;
    } catch(e) { return null; }
  },

  fetchAchDebitDetail: async (apiKey: string, debitId: string) => {
      try {
        const res = await fetchWithRetry(`${getBaseUrl(apiKey)}/ach_debits/${debitId}`, {
            method: 'GET',
            headers: { 'Authorization': headers(apiKey)['Authorization'] }
        });
        if (!res.ok) return null;
        const json = await res.json();
        return json.id ? mapApiDebit(json) : null;
      } catch (e) { return null; }
  },

  fetchList: async (apiKey: string, endpoint: string, limit: number, page: number) => {
      // FIX: Check if endpoint already has query parameters
      const separator = endpoint.includes('?') ? '&' : '?';
      const url = `${getBaseUrl(apiKey)}/${endpoint}${separator}limit=${limit}&page=${page}`;
      
      const res = await fetchWithRetry(url, { 
          method: 'GET',
          headers: { 'Authorization': headers(apiKey)['Authorization'] } 
      });
      const json = await res.json();
      return json.data || [];
  },

  syncAllCustomers: async (apiKey: string, onProgress?: (msg: string) => void) => {
      let page = 1;
      const limit = 50;
      let keepFetching = true;
      let totalSynced = 0;

      while (keepFetching) {
          if (onProgress) onProgress(`Fetching customers list page ${page}...`);
          const list = await LotusService.fetchList(apiKey, 'customers', limit, page);
          
          if (list.length === 0) { keepFetching = false; break; }

          if (onProgress) onProgress(`Enriching ${list.length} customers from page ${page}...`);
          
          const fetchDetail = async (id: string) => {
              const c = await LotusService.getCustomer(apiKey, id);
              return c;
          };

          const richCustomers = await batchProcess(list, 'id', fetchDetail, 10);
          
          const mergedList = list.map((listItem: any) => {
              const rich = richCustomers.find((r:any) => r.id === listItem.id);
              return rich || { ...listItem, name: listItem.name || listItem.debtor_account_name || 'No Name' };
          });

          await DatabaseService.bulkUpsertCustomers(mergedList);
          totalSynced += mergedList.length;

          if (list.length < limit) keepFetching = false;
          else {
              page++;
              await new Promise(r => setTimeout(r, 200)); // Rate limit
          }
      }
      return totalSynced;
  },

  syncAllMandates: async (apiKey: string, onProgress?: (msg: string) => void) => {
      let page = 1;
      const limit = 50;
      let keepFetching = true;

      while (keepFetching) {
          if (onProgress) onProgress(`Fetching mandates list page ${page}...`);
          const list = await LotusService.fetchList(apiKey, 'mandates', limit, page);
          
          if (list.length === 0) break;

          if (onProgress) onProgress(`Retrieving details for ${list.length} mandates...`);

          const fetchDetail = (id: string) => LotusService.getMandate(apiKey, id);
          const richMandates = await batchProcess(list, 'id', fetchDetail, 10);
          
          await DatabaseService.bulkUpsertMandates(richMandates);

          if (list.length < limit) keepFetching = false;
          else {
               page++;
               await new Promise(r => setTimeout(r, 200)); // Rate limit
          }
      }
  },

  syncAllAchDebits: async (apiKey: string, onProgress?: (msg: string) => void, forceFullSync: boolean = false): Promise<number> => {
      let page = 1;
      const limit = 50;
      let keepFetching = true;
      let totalSynced = 0;

      while (keepFetching) {
          if (onProgress) onProgress(`Scanning debits list page ${page}...`);
          let list = [];
          
          try {
             list = await LotusService.fetchList(apiKey, 'ach_debits', limit, page);
          } catch(e) {
             console.error(`Error fetching page ${page}, stopping sync loop.`, e);
             break;
          }
          
          if (!list || list.length === 0) break;

          // 1. Immediate Save (Fast Update Status/Amount)
          const mappedList = list.map(mapApiDebit);
          await DatabaseService.bulkUpsertDebits(mappedList);
          
          // 2. Identification of Candidates for Deep Sync
          // We need deep sync if:
          // a) It's not in DB yet
          // b) It's in DB but status is 'confirmed'/'settled' AND we miss UMRN/UTR
          const ids = list.map((i:any) => i.id);
          const existingMap = await DatabaseService.getDebitsByIds(ids);
          
          const candidatesToDeepFetch: any[] = [];

          for (const listItem of list) {
              const local = existingMap.find((e:any) => e.id === listItem.id);
              
              let needsDeep = false;
              if (!local) {
                  needsDeep = true; // New record
              } else {
                  const isFinal = ['confirmed', 'settled', 'successful'].includes(listItem.status);
                  // Check if we are missing key data that only detail API has
                  const missingDetails = (!local.umrn && isFinal) || (!local.utr && isFinal) || !local.mandate_id;
                  if (missingDetails) needsDeep = true;
              }

              if (needsDeep || forceFullSync) {
                  candidatesToDeepFetch.push(listItem);
              }
          }

          if (candidatesToDeepFetch.length > 0) {
              if (onProgress) onProgress(`Deep fetching ${candidatesToDeepFetch.length} records on page ${page}...`);
              
              // Use batch process to hit GET /ach_debits/:id
              const richDebits = await batchProcess(candidatesToDeepFetch, 'id', (id) => LotusService.fetchAchDebitDetail(apiKey, id), 10);
              
              // Save rich data (will merge correctly due to new DB logic)
              await DatabaseService.bulkUpsertDebits(richDebits);
              totalSynced += richDebits.length;
          } else {
              totalSynced += list.length;
          }

          if (list.length < limit) keepFetching = false;
          else {
              page++;
              await new Promise(r => setTimeout(r, 200)); // Rate limit
          }
      }
      return totalSynced;
  },

  getCustomerFullDetails: async (apiKey: string, customerId: string) => {
    const customer = await LotusService.getCustomer(apiKey, customerId);
    
    // Fetch banks - DEEP FETCH bank details to get IFSC/Bank Name
    const banksList = await LotusService.fetchList(apiKey, `customers/${customerId}/bank_accounts`, 100, 1);
    const richBanks = await batchProcess(banksList, 'id', (id) => LotusService.getBankAccount(apiKey, id), 5);
    
    // Fetch mandates
    const mandatesList = await LotusService.fetchList(apiKey, `customers/${customerId}/mandates`, 100, 1);
    const richMandates = await batchProcess(mandatesList, 'id', (id) => LotusService.getMandate(apiKey, id), 5);
    
    // Fetch Debits linked to this customer
    // Note: 'ach_debits?customer=...' already has a '?'
    const debitsList = await LotusService.fetchList(apiKey, `ach_debits?customer=${customerId}`, 100, 1);
    
    // Auto-enrich these debits
    if (debitsList.length > 0) {
        const richDebits = await batchProcess(debitsList, 'id', (id) => LotusService.fetchAchDebitDetail(apiKey, id), 5);
        await DatabaseService.bulkUpsertDebits(richDebits);
        return {
            customer: customer || { id: customerId },
            banks: richBanks || [],
            mandates: richMandates || [],
            achDebits: richDebits || []
        };
    }

    return {
        customer: customer || { id: customerId },
        banks: richBanks || [],
        mandates: richMandates || [],
        achDebits: debitsList.map(mapApiDebit) || []
    };
  },

  getBatchAchDetails: async (apiKey: string, debitIds: string[], onProgress?: (count: number) => void) => {
      return batchProcess(debitIds, '', (id) => LotusService.getAchDebit(apiKey, id), 5);
  },
  
  createCustomer: async (apiKey: string, data: CustomerData) => {
    const response = await fetch(`${getBaseUrl(apiKey)}/customers`, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify({
        name: data.fullName,
        email: data.email,
        mobile: data.phone,
        reference1: data.reference1
      })
    });
    const json = await response.json();
    if (json.id) await DatabaseService.upsertCustomer(json);
    return json;
  },

  createBankAccount: async (apiKey: string, customerId: string, bank: BankData) => {
    const response = await fetch(`${getBaseUrl(apiKey)}/bank_accounts`, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify({
        customer: customerId,
        account_number: bank.accountNumber,
        ifsc: bank.ifsc,
        account_holder_name: bank.accountName,
        account_type: bank.accountType
      })
    });
    return response.json();
  },

  createSource: async (apiKey: string, customerId: string, bankAccountId: string, bank: BankData, reference: string) => {
    const body = {
      type: "nach_debit",
      customer: customerId,
      bank_account: bankAccountId,
      nach_debit: {
        amount_maximum: bank.amountMaximum,
        debtor_agent_mmbid: bank.ifsc, 
        debtor_account_number: bank.accountNumber,
        debtor_account_type: bank.accountType,
        frequency: "ADHO", 
        date_final_collection: bank.mandateEndDate,
        reference1: reference
      }
    };
    const response = await fetch(`${getBaseUrl(apiKey)}/sources`, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify(body)
    });
    return response.json();
  },

  getSource: async (apiKey: string, sourceId: string) => {
    const response = await fetch(`${getBaseUrl(apiKey)}/sources/${sourceId}`, {
      method: 'GET',
      headers: { 'Authorization': headers(apiKey)['Authorization'] }
    });
    return response.json();
  },

  createAchDebit: async (apiKey: string, mandateId: string, amount: number, date: string, reference: string) => {
    const body = {
      mandate: mandateId,
      amount: Math.round(amount * 100), 
      date_charge: date,
      reference_creditor: reference
    };
    const response = await fetch(`${getBaseUrl(apiKey)}/ach_debits`, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify(body)
    });
    const json = await response.json();
    if(json.id) {
        const mapped = mapApiDebit(json);
        await DatabaseService.bulkUpsertDebits([mapped]);
    }
    return json;
  }
};