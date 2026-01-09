
import { CustomerData, Mandate, AchDebit, OnboardingState, LoanApplication } from "../types";

const DB_NAME = 'LotusPayDB';
const DB_VERSION = 2;

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const tx = (event.target as IDBOpenDBRequest).transaction;
      
      if (!db.objectStoreNames.contains('customers')) {
        const store = db.createObjectStore('customers', { keyPath: 'id' });
        store.createIndex('email', 'email', { unique: false });
        store.createIndex('mobile', 'mobile', { unique: false });
      }

      if (!db.objectStoreNames.contains('mandates')) {
        db.createObjectStore('mandates', { keyPath: 'id' });
      }

      let debitsStore;
      if (!db.objectStoreNames.contains('debits')) {
        debitsStore = db.createObjectStore('debits', { keyPath: 'id' });
        debitsStore.createIndex('mandate', 'mandate', { unique: false });
        debitsStore.createIndex('date', 'date', { unique: false });
      } else {
        debitsStore = tx?.objectStore('debits');
      }

      if (debitsStore && !debitsStore.indexNames.contains('created_at')) {
        debitsStore.createIndex('created_at', 'created_at', { unique: false });
      }

      if (!db.objectStoreNames.contains('loans')) {
        const loanStore = db.createObjectStore('loans', { keyPath: 'loanId' });
        loanStore.createIndex('customerId', 'customerId', { unique: false });
      }
    };
  });
};

export const DatabaseService = {
  upsertCustomer: async (customer: any) => {
    try {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('customers', 'readwrite');
        const store = tx.objectStore('customers');
        store.put(customer);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { }
  },

  bulkUpsertCustomers: async (customers: any[]) => {
    if (customers.length === 0) return;
    try {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('customers', 'readwrite');
        const store = tx.objectStore('customers');
        customers.forEach(newItem => {
            const getReq = store.get(newItem.id);
            getReq.onsuccess = () => {
                const existing = getReq.result;
                let merged = newItem;
                if (existing) {
                    if (existing.name && existing.name !== 'No Name' && (!newItem.name || newItem.name === 'No Name')) {
                        merged.name = existing.name;
                    }
                    merged = { ...existing, ...merged }; 
                }
                store.put(merged);
            };
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { }
  },
  
  getAllCustomers: async (): Promise<any[]> => {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('customers', 'readonly');
        const store = tx.objectStore('customers');
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch (e) { return []; }
  },

  upsertMandate: async (mandate: any) => {
     try {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('mandates', 'readwrite');
        const store = tx.objectStore('mandates');
        store.put(mandate);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { }
  },

  bulkUpsertMandates: async (mandates: any[]) => {
    if (mandates.length === 0) return;
    try {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('mandates', 'readwrite');
        const store = tx.objectStore('mandates');
        mandates.forEach(m => store.put(m));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { }
  },
  
  getAllMandates: async (): Promise<any[]> => {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('mandates', 'readonly');
        const store = tx.objectStore('mandates');
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch (e) { return []; }
  },

  bulkUpsertDebits: async (debits: any[]) => {
    if (debits.length === 0) return;
    try {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('debits', 'readwrite');
        const store = tx.objectStore('debits');
        debits.forEach(newItem => {
            const getReq = store.get(newItem.id);
            getReq.onsuccess = () => {
                const existing = getReq.result;
                let merged = newItem;
                if (existing) {
                    // Start with existing to keep UMRN/UTR, override with new status/amount
                    // But if new item is sparse (missing fields), we don't want to lose existing data.
                    // If we use { ...existing, ...newItem }, properties in newItem that are undefined won't overwrite existing.
                    // This assumes mapApiDebit sets missing fields to undefined, not null.
                    merged = { ...existing, ...newItem };
                }
                store.put(merged);
            };
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { }
  },

  getAllDebits: async (): Promise<any[]> => {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('debits', 'readonly');
        const store = tx.objectStore('debits');
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch (e) { return []; }
  },
  
  getDebitsByIds: async (ids: string[]): Promise<any[]> => {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('debits', 'readonly');
        const store = tx.objectStore('debits');
        const results: any[] = [];
        
        if (ids.length === 0) return resolve([]);
        
        let pending = ids.length;
        ids.forEach(id => {
            const req = store.get(id);
            req.onsuccess = () => {
                if (req.result) results.push(req.result);
                pending--;
                if (pending === 0) resolve(results);
            };
            req.onerror = () => {
                pending--;
                if (pending === 0) resolve(results);
            };
        });
      });
    } catch (e) { return []; }
  },
  
  getLatestDebitDate: async (): Promise<string | null> => {
    try {
        const all = await DatabaseService.getAllDebits();
        if (all.length === 0) return null;
        all.sort((a, b) => new Date(b.created_at || b.date).getTime() - new Date(a.created_at || a.date).getTime());
        return all[0].created_at || all[0].date;
    } catch (e) { return null; }
  },

  saveLoanApplication: async (loanApp: LoanApplication) => {
    try {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction('loans', 'readwrite');
        const store = tx.objectStore('loans');
        store.put(loanApp);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) { }
  },

  getLoansByCustomer: async (customerId: string): Promise<LoanApplication[]> => {
    try {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('loans', 'readonly');
        const store = tx.objectStore('loans');
        const index = store.index('customerId');
        const req = index.getAll(customerId);
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch (e) { return []; }
  }
};
