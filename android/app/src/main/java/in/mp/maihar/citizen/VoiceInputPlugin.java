package in.mp.maihar.citizen;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;

@CapacitorPlugin(name = "VoiceInput")
public class VoiceInputPlugin extends Plugin {

    @PluginMethod
    public void listen(PluginCall call) {
        String lang = call.getString("lang", "hi-IN");
        String prompt = call.getString("prompt", "Speak to describe the complaint");

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);

        try {
            startActivityForResult(call, intent, "handleSpeechResult");
        } catch (ActivityNotFoundException ex) {
            call.reject("Speech recognition service is not available on this device.");
        }
    }

    @ActivityCallback
    private void handleSpeechResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (result.getResultCode() == Activity.RESULT_CANCELED) {
            call.reject("Voice input cancelled");
            return;
        }

        Intent data = result.getData();
        ArrayList<String> matches = data != null
            ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            : null;
        String text = (matches != null && !matches.isEmpty() && matches.get(0) != null)
            ? matches.get(0).trim()
            : "";

        JSObject ret = new JSObject();
        ret.put("text", text);
        call.resolve(ret);
    }
}
