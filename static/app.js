const $ = id => document.getElementById(id);
$('file').addEventListener('change', () => {$('filename').textContent = $('file').files[0]?.name || 'Choose a file to upload';});
function list(id, items, empty){const node=$(id);node.replaceChildren(); if(!items.length){node.textContent=empty;return;} for(const item of items){const e=document.createElement(id==='matched'||id==='missing'?'span':'li');e.textContent=item;if(e.tagName==='SPAN')e.className='chip';node.append(e);}}
$('form').addEventListener('submit',async e=>{e.preventDefault();$('error').hidden=true;const button=$('submit');button.disabled=true;button.textContent='Analyzing…';const data=new FormData();data.append('resume',$('resume').value);data.append('job',$('job').value);data.append('ai',$('ai').checked);if($('file').files[0])data.append('file',$('file').files[0]);try{const response=await fetch('/api/analyze',{method:'POST',body:data});const r=await response.json();if(!response.ok)throw new Error(r.error||'Something went wrong.');$('score').textContent=r.score===null?'—':r.score+'%';$('score-note').textContent=r.score===null?'No listed skills recognized in the job description.':'of recognized job skills also appear in your resume.';list('matched',r.matched,'No matching skills found yet.');list('missing',r.missing,'No missing recognized skills found.');list('tips',r.tips,'');list('questions',r.questions,'');$('ai-result').hidden=!r.ai;if(r.ai){$('ai-summary').textContent=r.ai.summary;list('ai-suggestions',r.ai.suggestions,'');list('ai-questions',r.ai.questions,'');}$('form').hidden=true;$('results').hidden=false;$('results').scrollIntoView({behavior:'smooth'});}catch(err){$('error').textContent=err.message||'Could not connect to the server.';$('error').hidden=false;}finally{button.disabled=false;button.innerHTML='Analyze my match <span>↗</span>';}});
$('reset').addEventListener('click',()=>{$('results').hidden=true;$('form').hidden=false;$('form').scrollIntoView({behavior:'smooth'});});

const terms = Object.entries(JSON.parse($('vocab').textContent)).map(([term, label]) => [
  new RegExp('(?<![a-z0-9_+#])' + term.replace(/[.+]/g, '\\$&') + '(?![a-z0-9_+#])', 'i'), label
]);
function skills(text) {
  return new Set(terms.filter(([pattern]) => pattern.test(text)).map(([,label]) => label));
}
function preview() {
  const job = skills($('job').value), resume = skills($('resume').value);
  const count = [...job].filter(s => resume.has(s)).length;
  $('live').textContent = $('file').files.length ? 'Analyze to read the uploaded file' :
    !job.size || !$('resume').value.trim() ? 'Live skill match · Add resume text and job skills' :
    'Live match · ' + Math.round(count * 100 / job.size) + '% · ' + count + ' of ' + job.size + ' recognized skills';
  $('sample').hidden = Boolean($('file').files.length || $('resume').value || $('job').value);
  $('error').hidden = true;
}
$('form').addEventListener('input', preview);
$('clear').onclick = () => {
  $('form').reset();
  $('filename').textContent = 'Choose a file to upload';
  preview();
};
$('sample').onclick = () => {
  $('resume').value = 'Projects\nBuilt a campus event portal in Python and Flask for 300 users. Tracked changes with Git.';
  $('job').value = 'Junior backend developer\nBuild web services using Python and Flask. Use Git for version control and Docker for deployments.';
  preview();
};
$('reset').addEventListener('click', preview);
