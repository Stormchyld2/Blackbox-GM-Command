/** Sale unit semantics derived from the definitive Dead Zone catalogue. Mass is net sale-lot mass. */
export interface SaleUnit {label:string;count:number;measure:string;weightOz:number|null;specified:boolean}
export function resolveDeadZoneSaleUnit(label:string):SaleUnit {
 const lot=/^lot of (\d+) (.+)$/.exec(label);
 const count=lot?Number(lot[1]):label==="pair"?2:label==="dozen"?12:1;
 const measure=lot?lot[2]:label==="pair"||label==="dozen"?"each":label;
 if(!Number.isSafeInteger(count)||count<1||!["lb","oz","fl oz","each","kit","package","set","ft","US qt","each (capacity specified)","board or timber piece (dimensions specified)"].includes(measure))throw Error("Unknown Dead Zone sale unit: "+label);
 return {label,count,measure,weightOz:measure==="lb"?count*16:measure==="oz"?count:null,specified:!!lot||measure.includes("specified")};
}
