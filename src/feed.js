export async function readTable(signal) {
  const [[block], fees]=await Promise.all(['/api/blocks','/api/v1/fees/recommended'].map(async path=>{
    const response=await fetch('https://mempool.space'+path,{signal,cache:'no-store'});
    if(!response.ok)throw Error('Bitcoin feed unavailable');
    return response.json();
  }));
  if(!Number.isSafeInteger(block?.height)||block.height<0||!/^[a-f\d]{64}$/i.test(block.id)||
    !Number.isFinite(fees.fastestFee)||fees.fastestFee<0)throw Error('Invalid Bitcoin feed');
  return {height:block.height,hash:block.id,fee:fees.fastestFee,live:true};
}
