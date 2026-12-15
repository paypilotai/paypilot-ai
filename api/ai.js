export default async function handler(req,res){
 if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
 const key=process.env.TOKENHARBOR_API_KEY;
 if(!key) return res.status(503).json({error:'AI is not configured yet.'});
 const {message,context}=req.body||{};
 if(!message||String(message).length>2000) return res.status(400).json({error:'Please write a short message.'});
 try{
  const r=await fetch('https://tokenharbor.ai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({model:'deepseek-v4.1-flash:free',messages:[{role:'system',content:'You are PayPilot AI Assistant for a small business. Help with invoices, payments, clients, reminders and cash flow. Be clear, professional and concise. Reply in plain text only, never use markdown, asterisks or bold. Always write dates as DD-MM-YYYY. Do not claim you can create invoices, record payments or send reminders yourself; only advise and draft text. Business context: '+String(context||'').slice(0,3000)},{role:'user',content:String(message)}],max_tokens:600})});
  const d=await r.json();
  if(!r.ok) return res.status(502).json({error:'AI service is busy. Please try again.'});
  return res.status(200).json({reply:d.choices?.[0]?.message?.content||'No reply.'});
 }catch(e){return res.status(502).json({error:'AI service is busy. Please try again.'});}
}
