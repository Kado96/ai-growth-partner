import { useState } from "react";
import { motion } from "framer-motion";
import { Mail, Phone, MapPin, Send, Loader2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitContact } from "@/lib/api";
import { toast } from "sonner";
import { useConfig } from "@/hooks/use-config";

const Contact = () => {
  const { config } = useConfig();
  const email = config?.branding?.email || "kandekedonald@gmail.com";
  const phone = config?.branding?.phone || "+257 79 92 88 64";
  const address = config?.branding?.address || "Bujumbura, Burundi";

  const [form, setForm] = useState({ name: "", email: "", whatsapp: "", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await submitContact(form);
      toast.success("Message envoyé avec succès !");
      setForm({ name: "", email: "", whatsapp: "", message: "" });
    } catch (err) {
      toast.error("Erreur lors de l'envoi du message.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="contact" className="py-16 md:py-24 bg-emerald-50/60 relative overflow-hidden">
      <div className="container mx-auto px-4 md:px-8 max-w-7xl relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-12"
        >
          <span className="text-emerald-800 font-body font-bold text-xs uppercase tracking-widest bg-emerald-500/10 border border-emerald-500/20 px-4 py-1.5 rounded-full inline-block mb-3">
            Parlons ensemble
          </span>
          <h2 className="font-display font-extrabold text-3xl md:text-5xl text-slate-900 mt-2">Contactez-nous</h2>
          <p className="font-body text-slate-600 mt-4 max-w-xl mx-auto text-lg">
            Nous sommes là pour répondre à toutes vos questions et vous accompagner dans vos besoins.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-10 lg:gap-14 max-w-5xl mx-auto">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            className="space-y-6"
          >
            {[
              { icon: MapPin, title: "Adresse", content: address, href: undefined, color: "bg-primary/10 text-primary" },
              { icon: Phone, title: "Téléphone", content: phone, href: `tel:${phone.replace(/\s+/g, "")}`, color: "bg-letter-green/10 text-letter-green" },
              { icon: Mail, title: "Email", content: email, href: `mailto:${email}`, color: "bg-letter-blue/10 text-letter-blue" },
              { icon: Clock, title: "Disponibilité", content: "Lun - Ven : 8h00 - 18h00", href: undefined, color: "bg-amber-500/10 text-amber-600" },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-4">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${item.color}`}>
                  <item.icon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display text-lg text-slate-900">{item.title}</h3>
                  {item.href ? (
                    <a href={item.href} className="font-body text-slate-600 hover:text-blue-800 transition-colors">
                      {item.content}
                    </a>
                  ) : (
                    <p className="font-body text-slate-600">{item.content}</p>
                  )}
                </div>
              </div>
            ))}
          </motion.div>

          <motion.form
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-slate-200 space-y-4"
          >
            <div>
              <label htmlFor="form-name" className="font-body font-bold text-sm text-slate-800 mb-1 block">Nom complet</label>
              <input
                id="form-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-body text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/30 focus:border-blue-900/40"
                placeholder="Votre nom"
              />
            </div>
            <div>
              <label htmlFor="form-email" className="font-body font-bold text-sm text-slate-800 mb-1 block">Email</label>
              <input
                id="form-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-body text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/30 focus:border-blue-900/40"
                placeholder="votre@email.com"
              />
            </div>
            <div>
              <label htmlFor="form-whatsapp" className="font-body font-bold text-sm text-slate-800 mb-1 block">Téléphone / WhatsApp</label>
              <input
                id="form-whatsapp"
                name="whatsapp"
                type="tel"
                value={form.whatsapp || ""}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-body text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/30 focus:border-blue-900/40"
                placeholder="+257 79 00 00 00"
              />
            </div>
            <div>
              <label htmlFor="form-message" className="font-body font-bold text-sm text-slate-800 mb-1 block">Message</label>
              <textarea
                id="form-message"
                name="message"
                required
                rows={4}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-body text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/30 focus:border-blue-900/40 resize-none"
                placeholder="Votre message..."
              />
            </div>
            <Button variant="default" type="submit" className="w-full rounded-2xl h-12 font-bold gap-2 bg-blue-900 hover:bg-blue-800" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              {isSubmitting ? "Envoi..." : "Envoyer"}
            </Button>
          </motion.form>
        </div>
      </div>
    </section>
  );
};

export default Contact;
