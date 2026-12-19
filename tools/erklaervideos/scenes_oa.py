import os; EV=os.environ.get('EV_DIR','/var/tmp/ev'); os.makedirs(EV,exist_ok=True)
import json, sys
import subprocess, urllib.request, wave
INSTR="Sprich auf Deutsch, freundlich, ruhig und klar, wie ein professioneller Sprecher in einem Erklärvideo für eine Software. Den Firmennamen Performance Growth sprichst du englisch aus. Englische Wörter wie Lead, Leads, Chats, App, Pipeline, Videocall, Google und Outlook sprichst du englisch aus."
def synth(text,out):
    req=urllib.request.Request('https://api.openai.com/v1/audio/speech',data=json.dumps(dict(model='gpt-4o-mini-tts',voice='onyx',input=text,instructions=INSTR,response_format='wav')).encode(),headers={'Authorization':'Bearer proxy-injected','Content-Type':'application/json'})
    open(out+'.tmp.wav','wb').write(urllib.request.urlopen(req,timeout=120).read())
    subprocess.run(['ffmpeg','-v','error','-y','-i',out+'.tmp.wav','-ar','48000','-ac','1',out],check=True)
    d=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',out],capture_output=True,text=True).stdout)
    return d,0
KURZ=[
 ("intro","", "Willkommen bei Performance Growth. In einer Minute zeigen wir Ihnen das Wichtigste."),
 ("heute","Heute: alles, was heute zu tun ist","Ihr Startpunkt ist ‚Heute‘. Ganz oben steht, wer auf Sie wartet, dann was heute fällig ist, darunter Ihre Termine und Anrufe."),
 ("termin","Termin antippen","Tippen Sie auf einen Termin. Sie sehen sofort, was der Assistent schon gefragt hat."),
 ("nachrichten_chat","Nachrichten: Ihr WhatsApp-Assistent","Ihr WhatsApp-Assistent schreibt neue Leads in wenigen Minuten an und bucht Termine direkt in Ihren Kalender."),
 ("kontakte_pipeline","Kontakte: alle Leads im Überblick","Unter ‚Kontakte‘ finden Sie alle Leads, als Liste oder als Pipeline."),
 ("wachstum_zahlen","Wachstum: Ihre Zahlen","Und unter ‚Wachstum‘ sehen Sie direkt Ihre Zahlen und Ihr Werbebudget."),
 ("outro","","Fragen? Klicken Sie unten links auf ‚Hilfe‘. Leo, Ihre KI-Hilfe, ist jederzeit für Sie da. Viel Erfolg!"),
]
LANG=[
 ("intro","", "Willkommen bei Performance Growth. In den nächsten Minuten zeigen wir Ihnen Schritt für Schritt, wie Sie mit der Software arbeiten."),
 ("nav","Die vier Bereiche","Links finden Sie die vier Bereiche: Heute, Kontakte, Nachrichten und Wachstum. Auf dem Handy finden Sie dieselben Bereiche unten am Bildschirmrand."),
 ("heute","Heute: Ihr Startpunkt","‚Heute‘ ist Ihr Startpunkt. Ganz oben steht, wer auf Sie wartet. Darunter folgen neue Leads, offene Ergebnisse unter ‚Wie lief es?‘ und was heute fällig ist, dann Ihre Termine und Anrufe. Am Computer öffnet sich rechts direkt die erste Aufgabe."),
 ("braucht","Wartet auf Sie","Unter ‚Wartet auf Sie‘ stehen Leads, die geantwortet haben. Mit ‚Antworten‘ öffnen Sie direkt den Chat."),
 ("termin","Ihre Termine","Bei Ihren Terminen sehen Sie die Zusammenfassung des Assistenten: Lebenssituation, Interesse und Rückfragen. Anrufen oder Videocall starten Sie mit einem Klick."),
 ("phase","Phase und Ergebnis","Oben im Kontakt sehen Sie die Phase. Ein Klick öffnet die Auswahl. Dort tragen Sie auch einen Abschluss ein oder schließen einen Lead ohne Interesse ab."),
 ("aktionen","Anrufen, Chat, Wiedervorlage","Darunter rufen Sie an, schreiben im Chat oder setzen eine Wiedervorlage. E-Mail und Termin finden Sie unter ‚Mehr‘. Nach einem Anruf tragen Sie mit einem Klick ein, ob Sie den Lead erreicht haben."),
 ("notizen","Angaben und Notizen","Darunter stehen alle Angaben aus dem Formular und Ihre Notizen."),
 ("vorbereiten","Termin vorbereiten","Unter dem Termin steht ‚Vorbereiten: Angebot rechnen‘. Dort tragen Sie die Beiträge aus Ihrem Tarifrechner ein, und mit ‚Präsentation öffnen‘ zeigen Sie das Angebot im Termin."),
 ("anrufliste","Heute fällig und Anrufliste","Unter ‚Heute fällig‘ stehen Ihre Wiedervorlagen, Überfälliges ist rot markiert. Mit ‚Anrufen‘ rufen Sie direkt an. ‚Morgen wieder‘ und ‚Erledigt‘ finden Sie unter den drei Punkten. Mit ‚Anrufliste starten‘ rufen Sie alle nacheinander an und tragen nach jedem Anruf das Ergebnis ein."),
 ("nachrichten","Nachrichten","Unter ‚Nachrichten‘ finden Sie alle WhatsApp-Gespräche mit Ihren Leads."),
 ("chat","Ihr WhatsApp-Assistent","Ihr Assistent schreibt jeden neuen Lead in wenigen Minuten an, in Ihrem Namen. Er stellt die wichtigsten Fragen und bucht den Termin in eine freie Zeit Ihres Kalenders. Bestätigung und Erinnerung schickt er automatisch."),
 ("selbst","Selbst schreiben","Möchten Sie selbst antworten, schreiben Sie einfach los. Dann hält sich der Assistent in diesem Chat zurück."),
 ("kontakte","Kontakte","Unter ‚Kontakte‘ sehen Sie zuerst, was zu erledigen ist, jeweils mit Phase und nächstem Schritt. Fehlt ein nächster Schritt, klicken Sie auf ‚Nächsten Schritt festlegen‘."),
 ("pipeline","Pipeline","In der Pipeline sehen Sie jeden Lead nach Phase. Am Computer ziehen Sie Karten einfach in die nächste Spalte. Leads ohne Interesse stehen gesammelt unter ‚Verloren‘."),
 ("wachstum","Wachstum: Rechnet sich das?","Unter ‚Wachstum‘ sehen Sie zuerst, ob sich Ihre Werbung rechnet. Darunter zeigt ‚Vom Lead zum Kunden‘, wie viele Leads Sie erreichen, wie viele einen Termin bekommen und wie viele Kunden werden."),
 ("budget","Werbebudget, Produkte und Pause","Weiter unten stellen Sie Ihr Werbebudget ein, sehen Ihre Produkte und tragen eine Pause ein, zum Beispiel für den Urlaub."),
 ("kalender","Mein Kalender","Unter ‚Mein Kalender‘ verbinden Sie Ihren Google- oder Outlook-Kalender und legen fest, wann Leads Termine buchen dürfen. Der Assistent bietet nur diese Zeiten an, und nur, wenn Sie dann frei sind."),
 ("team","Team","Arbeiten Sie im Team? Dann laden Sie unter ‚Team‘ Ihre Berater ein. Neue Leads werden automatisch reihum verteilt."),
 ("outro","","Wenn Sie Fragen haben, klicken Sie unten links auf ‚Hilfe‘. Leo, Ihre KI-Hilfe, antwortet sofort, und mit einem Klick erreichen Sie unser Team. Viel Erfolg mit Performance Growth!"),
]
for name,L in [(n,l) for n,l in (("kurz",KURZ),("lang",LANG)) if n in (sys.argv[1:] or ["kurz","lang"])]:
    out=[]
    for i,(act,cap,text) in enumerate(L):
        f=f"{EV}/{name}_{i:02d}.wav"; d,h=synth(text.replace("‚","„").replace("‘","“"),f)
        out.append(dict(act=act,cap=cap,text=text,wav=f,dur=round(d,2)))
    json.dump(out,open(f"{EV}/{name}.json","w"),ensure_ascii=False,indent=1)
    print(name, round(sum(x['dur'] for x in out),1), "s")
