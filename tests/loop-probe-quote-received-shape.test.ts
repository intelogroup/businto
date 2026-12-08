import { describe, it, expect } from 'vitest';
import { emailTemplates } from '@/lib/email';

// Probe cycle 2026-12-07-2052: quoteReceived (single-quote) price hostile shapes.
// Invariant: template never throws bare TypeError; a non-number/non-finite price
// denotes no usable price (renders 'Estimate (TBD)', as this template does for
// price 0) and never a fabricated $ amount; genuine values behave exactly.
const base:any={userName:'Synthetic Rider',operatorName:'Synthetic Operator',price:150,vehicleType:'mini_bus',requestId:'req-synthetic-1',quoteId:'quote-synthetic-1'};
describe('quoteReceived shape totality',()=>{
  it('control: genuine values exact',()=>{
    const out=emailTemplates.quoteReceived({...base});
    expect(out.subject).toBe('New Quote Received: $150 from Synthetic Operator');
    expect(out.html).toContain('$150.00');
    const zero=emailTemplates.quoteReceived({...base,price:0});
    expect(zero.html).toContain('Estimate (TBD)');
  });
  it('hostile: non-number/non-finite price never throws, no fabricated price',()=>{
    const hostile:any[]=['150',true,['150'],{amount:150},null,undefined,NaN,Infinity];
    for(const v of hostile){
      let out:any;
      expect(()=>{out=emailTemplates.quoteReceived({...base,price:v});},`threw price ${String(v)}`).not.toThrow();
      expect(out.html).toContain('Estimate (TBD)');
      expect(out.html).not.toContain('$150.00');
      expect(out.html).not.toContain('$NaN');
      expect(out.html).not.toContain('$Infinity');
    }
  });
});
