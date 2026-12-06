import { RepairCenter } from '@/types';

export const REPAIR_CENTERS: RepairCenter[] = [
  // North America
  { id: 'rc1', region: 'North America', name: 'D-Central Technologies', location: 'Montreal, Quebec (Canada)', status: 'Active', specialization: 'Antminer S9/S17/S19, Mods', description: 'Known for Antminer repairs and home-mining modifications. Offers training.' },
  { id: 'rc2', region: 'North America', name: 'Viperatech', location: 'USA / Global', status: 'Active', specialization: 'Bitmain, Whatsminer', description: 'Parts sales and device repair.' },
  { id: 'rc3', region: 'North America', name: 'ASICMaster', location: 'Chicago, IL (USA)', status: 'Active', specialization: 'MicroBT Partner', description: 'Renowned service center.' },
  { id: 'rc4', region: 'North America', name: 'MyRig', location: 'Denver (USA) / Dubai', status: 'Active', specialization: 'General', description: 'Global presence.' },
  // Europe
  { id: 'rc5', region: 'Europe', name: 'Zeus Mining', location: 'Germany / China', status: 'Active', specialization: 'Parts & Logistics', description: 'Major parts distributor with repair center network.' },
  { id: 'rc6', region: 'Europe', name: 'Kentino', location: 'Czech Republic', status: 'Active', specialization: 'HPC & ASIC', description: 'High-performance computing and ASIC repair expert in Central Europe.' },
  { id: 'rc7', region: 'Europe', name: 'AsicMinerz', location: 'Budapest, Hungary', status: 'Active', specialization: 'EU Customers', description: 'Focus on EU clients to avoid customs issues.' },
  // GUS & Russia
  { id: 'rc8', region: 'GUS & Russia', name: 'Service-Bitmain.ru / Minerfixes', location: 'Irkutsk / Moscow', status: 'Active', specialization: 'Bitmain', description: 'Large workshops in low-cost energy regions.' },
  { id: 'rc9', region: 'GUS & Russia', name: 'MicroBT Authorized Center (Enegix)', location: 'Ekibastuz, Kazakhstan', status: 'Active', specialization: 'Whatsminer', description: 'Major cooperation with data center operator Enegix.' },
  // Middle East
  { id: 'rc10', region: 'Middle East', name: 'MyRig Dubai', location: 'JLT, Dubai (UAE)', status: 'Active', specialization: 'Hashboards, PSUs', description: 'Hub between China and West. Often offers free diagnostics.' },
  // South America
  { id: 'rc11', region: 'South America', name: 'VA TECHNOLOGY E.A.S', location: 'Ciudad del Este / Asunción (Paraguay)', status: 'Active', specialization: 'LATAM Region', description: 'Local service partner for major distributors.' },
];
