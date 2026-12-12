package com.qoremusic.app;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "QqLogin")
public class QqLoginPlugin extends Plugin {

    @PluginMethod
    public void openLogin(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }
        Intent intent = new Intent(activity, QqLoginActivity.class);
        startActivityForResult(call, intent, "handleLoginResult");
    }

    @ActivityCallback
    private void handleLoginResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            String cookie = result.getData().getStringExtra(QqLoginActivity.EXTRA_COOKIE);
            ret.put("cookie", cookie);
        } else {
            ret.put("cookie", (Object) null);
        }
        call.resolve(ret);
    }
}
