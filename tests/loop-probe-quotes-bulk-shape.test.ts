import { describe, it, expect } from 'vitest';
import { emailTemplates } from '@/lib/email';

// Probe cycle 2026-12-07-1252: quotesBulkReceived price/vehicle hostile shapes.
// Invariant: template never throws bare TypeError; a non-number/non-finite price
// denotes no usable price (renders TBD, as sibling templates do for price 0),
// a non-string vehicleType denotes no usable vehicle (renders em dash),
// genuine values behave exactly.
const base:any={userName:'Synthetic Rider',requestId:'req-synthetic-1',quotes:[{operatorName:'Synthetic Operator',price:150,vehicleType:'mini_bus',note:'ok'}]};
describe('quotesBulkReceived shape totality',()=>{
  it('control: genuine values exact',()=>{
    const out=emailTemplates.quotesBulkReceived({...base});
    expect(out.subject).toBe('1 quotes ready for your transport request');
    expect(out.html).toContain('$150.00');
    expect(out.html).toContain('mini bus');
  });
  it('hostile: non-number price / non-string vehicle never throws, no fabricated price',()=>{
    const hostilePrices:any[]=['150',true,['150'],{amount:150},null,undefined,NaN];
    for(const v of hostilePrices){
      let out:any;
      expect(()=>{out=emailTemplates.quotesBulkReceived({...base,quotes:[{operatorName:'Op',price:v,vehicleType:'mini_bus'}]});},`threw price ${String(v)}`).not.toThrow();
      expect(out.html).not.toContain('$NaN');
      expect(out.html).not.toContain('$150.00');
    }
    const hostileVehicles:any[]=[12345,true,['mini_bus'],{type:'mini_bus'},null,undefined];
    for(const v of hostileVehicles){
      let out:any;
      expect(()=>{out=emailTemplates.quotesBulkReceived({...base,quotes:[{operatorName:'Op',price:150,vehicleType:v}]});},`threw vehicle ${String(v)}`).not.toThrow();
      expect(out.html).toContain('$150.00');
    }
  });
});
